// File plumbing for the web page: native pickers, save dialogs, byte transfer
// and folder scanning. Every path that arrives from the frontend is checked
// before use (exists / is a directory / is a file).

use serde::Serialize;
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use tauri::ipc::Response;
use tauri::{AppHandle, Manager};
use tauri_plugin_dialog::DialogExt;

#[cfg(windows)]
const CREATE_NO_WINDOW: u32 = 0x0800_0000;

#[derive(Serialize, Clone)]
pub struct Entry {
    pub path: String,
    pub name: String,
    pub size: u64,
    pub ext: String,
}

fn make_entry(p: &Path) -> Option<Entry> {
    let meta = std::fs::metadata(p).ok()?;
    if !meta.is_file() {
        return None;
    }
    let name = p.file_name()?.to_string_lossy().to_string();
    let ext = p
        .extension()
        .map(|e| e.to_string_lossy().to_lowercase())
        .unwrap_or_default();
    Some(Entry {
        path: p.to_string_lossy().to_string(),
        name,
        size: meta.len(),
        ext,
    })
}

const AUDIO_EXT: &[&str] = &[
    "wav", "wave", "flac", "mp3", "ogg", "oga", "opus", "ape", "m4a", "aac", "mp4", "m4b", "wma",
    "aiff", "aif", "aifc", "webm", "mkv", "mov", "avi", "m4v", "3gp", "flv", "mpg", "mpeg", "ts",
    "mts", "vob",
];

fn walk(dir: &Path, depth: u32, out: &mut Vec<Entry>) {
    if depth > 8 || out.len() > 5000 {
        return;
    }
    let Ok(rd) = std::fs::read_dir(dir) else { return };
    for item in rd.flatten() {
        let p = item.path();
        let Ok(ft) = item.file_type() else { continue };
        if ft.is_dir() {
            walk(&p, depth + 1, out);
        } else if ft.is_file() {
            let name = p.file_name().map(|n| n.to_string_lossy().to_string()).unwrap_or_default();
            if name.starts_with('.') {
                continue;
            }
            let ext = p
                .extension()
                .map(|e| e.to_string_lossy().to_lowercase())
                .unwrap_or_default();
            if AUDIO_EXT.contains(&ext.as_str()) {
                if let Some(e) = make_entry(&p) {
                    out.push(e);
                }
            }
        }
    }
}

fn from_dialog(_app: &AppHandle, f: tauri_plugin_dialog::FilePath) -> Option<PathBuf> {
    f.into_path().ok()
}

#[tauri::command]
pub async fn pick_files(app: AppHandle) -> Result<Vec<Entry>, String> {
    let picked = app
        .dialog()
        .file()
        .set_title("Select audio files")
        .add_filter("Audio and video", AUDIO_EXT)
        .add_filter("All files", &["*"])
        .blocking_pick_files();
    Ok(picked
        .unwrap_or_default()
        .into_iter()
        .filter_map(|f| from_dialog(&app, f))
        .filter_map(|p| make_entry(&p))
        .collect())
}

#[tauri::command]
pub async fn pick_folder_entries(app: AppHandle) -> Result<Vec<Entry>, String> {
    let picked = app
        .dialog()
        .file()
        .set_title("Select a folder of audio files")
        .blocking_pick_folder();
    let Some(file) = picked.and_then(|f| from_dialog(&app, f)) else {
        return Ok(vec![]);
    };
    let mut out = Vec::new();
    walk(&file, 0, &mut out);
    Ok(out)
}

#[tauri::command]
pub async fn scan_paths(paths: Vec<String>) -> Result<Vec<Entry>, String> {
    let mut out = Vec::new();
    for raw in paths {
        let p = PathBuf::from(&raw);
        if p.is_dir() {
            walk(&p, 0, &mut out);
        } else if let Some(e) = make_entry(&p) {
            out.push(e);
        }
    }
    Ok(out)
}

#[tauri::command]
pub async fn pick_output_folder(app: AppHandle, current: Option<String>) -> Result<Option<String>, String> {
    let mut dlg = app.dialog().file().set_title("Choose output folder");
    if let Some(dir) = current.filter(|d| Path::new(d).is_dir()) {
        dlg = dlg.set_directory(dir);
    }
    Ok(dlg
        .blocking_pick_folder()
        .and_then(|f| from_dialog(&app, f))
        .map(|p| p.to_string_lossy().to_string()))
}

#[tauri::command]
pub fn default_output_dir(app: AppHandle) -> String {
    let base = app
        .path()
        .download_dir()
        .or_else(|_| app.path().home_dir())
        .unwrap_or_else(|_| std::env::temp_dir());
    let dir = base.join("FliC-FlaC 2.0");
    let _ = std::fs::create_dir_all(&dir);
    dir.to_string_lossy().to_string()
}

#[tauri::command]
pub async fn save_copy(app: AppHandle, src: String, suggested: String) -> Result<Option<String>, String> {
    let source = PathBuf::from(&src);
    if !source.is_file() {
        return Err("converted file is gone".into());
    }
    let picked = app
        .dialog()
        .file()
        .set_title("Save converted audio")
        .set_file_name(&suggested)
        .blocking_save_file();
    let Some(target) = picked.and_then(|f| from_dialog(&app, f)) else {
        return Ok(None);
    };
    std::fs::copy(&source, &target).map_err(|e| format!("copy failed: {e}"))?;
    Ok(Some(target.to_string_lossy().to_string()))
}

#[tauri::command]
pub async fn save_bytes(
    app: AppHandle,
    suggested: String,
    data: Vec<u8>,
) -> Result<Option<String>, String> {
    let picked = app
        .dialog()
        .file()
        .set_title("Save file")
        .set_file_name(&suggested)
        .blocking_save_file();
    let Some(target) = picked.and_then(|f| from_dialog(&app, f)) else {
        return Ok(None);
    };
    std::fs::write(&target, data).map_err(|e| format!("write failed: {e}"))?;
    Ok(Some(target.to_string_lossy().to_string()))
}

#[tauri::command]
pub fn read_bytes(path: String) -> Result<Response, String> {
    let p = PathBuf::from(&path);
    if !p.is_file() {
        return Err(format!("file not found: {path}"));
    }
    let bytes = std::fs::read(&p).map_err(|e| format!("read failed: {e}"))?;
    Ok(Response::new(bytes))
}

#[tauri::command]
pub fn write_temp_bytes(name: String, data: Vec<u8>) -> Result<String, String> {
    let safe: String = name
        .chars()
        .map(|c| if c.is_alphanumeric() || c == '.' || c == '-' || c == '_' { c } else { '_' })
        .collect();
    let dir = std::env::temp_dir().join("flic-flac-2-0");
    std::fs::create_dir_all(&dir).map_err(|e| format!("temp folder failed: {e}"))?;
    let path = dir.join(if safe.is_empty() { "temp.bin".to_string() } else { safe });
    std::fs::write(&path, data).map_err(|e| format!("temp write failed: {e}"))?;
    Ok(path.to_string_lossy().to_string())
}

#[tauri::command]
pub fn remove_temp(path: String) -> bool {
    let temp = std::env::temp_dir().join("flic-flac-2-0");
    let p = PathBuf::from(&path);
    if p.starts_with(&temp) {
        std::fs::remove_file(&p).is_ok()
    } else {
        false
    }
}

#[tauri::command]
pub fn file_size(path: String) -> u64 {
    std::fs::metadata(&path).map(|m| m.len()).unwrap_or(0)
}

#[tauri::command]
pub fn open_folder(path: String) {
    let target = if Path::new(&path).is_dir() {
        path
    } else {
        Path::new(&path)
            .parent()
            .map(|p| p.to_string_lossy().to_string())
            .unwrap_or(path)
    };
    let mut cmd = Command::new("explorer");
    cmd.arg(target).stdout(Stdio::null()).stderr(Stdio::null());
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        cmd.creation_flags(CREATE_NO_WINDOW);
    }
    let _ = cmd.spawn();
}

/// Used by the self-test: create a small WAV tone and an output folder.
#[tauri::command]
pub fn selftest_tone() -> Result<serde_json::Value, String> {
    let dir = std::env::temp_dir().join("flic-flac-selftest");
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let wav = dir.join("tone.wav");
    let sr = 44_100u32;
    let secs = 1u32;
    let samples = sr * secs;
    let data_len = samples * 2;
    let mut buf = Vec::with_capacity(44 + data_len as usize);
    buf.extend_from_slice(b"RIFF");
    buf.extend_from_slice(&(36 + data_len).to_le_bytes());
    buf.extend_from_slice(b"WAVEfmt ");
    buf.extend_from_slice(&16u32.to_le_bytes());
    buf.extend_from_slice(&1u16.to_le_bytes());
    buf.extend_from_slice(&1u16.to_le_bytes());
    buf.extend_from_slice(&sr.to_le_bytes());
    buf.extend_from_slice(&(sr * 2).to_le_bytes());
    buf.extend_from_slice(&2u16.to_le_bytes());
    buf.extend_from_slice(&16u16.to_le_bytes());
    buf.extend_from_slice(b"data");
    buf.extend_from_slice(&data_len.to_le_bytes());
    for i in 0..samples {
        let t = i as f32 / sr as f32;
        let v = (t * 440.0 * std::f32::consts::TAU).sin() * 0.3;
        buf.extend_from_slice(&((v * 32767.0) as i16).to_le_bytes());
    }
    std::fs::write(&wav, &buf).map_err(|e| e.to_string())?;
    Ok(serde_json::json!({
        "wav": wav.to_string_lossy(),
        "outDir": dir.to_string_lossy(),
        "size": buf.len(),
    }))
}

#[tauri::command]
pub fn selftest_report(app: AppHandle, ok: bool, payload: String) {
    let target = std::env::var("FLICFLAC_SELFTEST_OUT")
        .unwrap_or_else(|_| std::env::temp_dir().join("flic-flac-selftest.json").to_string_lossy().to_string());
    let _ = std::fs::write(&target, &payload);
    eprintln!("SELFTEST {payload}");
    app.exit(if ok { 0 } else { 1 });
}
