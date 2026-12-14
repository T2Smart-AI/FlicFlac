// Native ffmpeg engine: locate the binary, probe durations, run conversions.
//
// Safety: ffmpeg is spawned with std::process::Command and a plain argument
// vector. No shell is involved, so paths and tags can never be interpreted as
// shell commands. Only the output argument (always the last one) is rewritten,
// to apply the overwrite / unique-name rule.

use serde::{Deserialize, Serialize};
use std::collections::VecDeque;
use std::io::{BufRead, BufReader};
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::sync::{Arc, Mutex};
use std::time::Instant;
use tauri::{AppHandle, Emitter};

use crate::Jobs;

#[cfg(windows)]
const CREATE_NO_WINDOW: u32 = 0x0800_0000;

fn hidden(cmd: &mut Command) {
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        cmd.creation_flags(CREATE_NO_WINDOW);
    }
    #[cfg(not(windows))]
    let _ = cmd;
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct EngineInfo {
    pub found: bool,
    pub path: String,
    pub version: String,
    pub source: String,
    pub probe: bool,
}

fn exe_dir() -> PathBuf {
    std::env::current_exe()
        .ok()
        .and_then(|p| p.parent().map(|p| p.to_path_buf()))
        .unwrap_or_else(|| PathBuf::from("."))
}

fn runnable(exe: &Path) -> Option<String> {
    let mut cmd = Command::new(exe);
    cmd.arg("-version").stdout(Stdio::piped()).stderr(Stdio::null());
    hidden(&mut cmd);
    let out = cmd.output().ok()?;
    if !out.status.success() {
        return None;
    }
    let text = String::from_utf8_lossy(&out.stdout);
    Some(text.lines().next().unwrap_or("ffmpeg").trim().to_string())
}

/// Search order: explicit env var, the folder that holds the app exe (portable
/// layout), its resources/bin subfolders, then PATH.
pub fn locate() -> Option<(PathBuf, String, String)> {
    if let Ok(explicit) = std::env::var("FLICFLAC_FFMPEG") {
        let p = PathBuf::from(explicit);
        if let Some(v) = runnable(&p) {
            return Some((p, v, "FLICFLAC_FFMPEG".into()));
        }
    }
    let dir = exe_dir();
    let candidates = [
        (dir.join("ffmpeg.exe"), "next to the app exe"),
        (dir.join("resources").join("ffmpeg.exe"), "app resources"),
        (dir.join("bin").join("ffmpeg.exe"), "bin folder"),
    ];
    for (p, label) in candidates {
        if p.is_file() {
            if let Some(v) = runnable(&p) {
                return Some((p, v, label.into()));
            }
        }
    }
    if let Some(v) = runnable(Path::new("ffmpeg")) {
        return Some((PathBuf::from("ffmpeg"), v, "PATH".into()));
    }
    None
}

pub fn info() -> EngineInfo {
    match locate() {
        Some((path, version, source)) => {
            let probe = ffprobe_path(&path).is_some();
            EngineInfo {
                found: true,
                path: path.to_string_lossy().to_string(),
                version,
                source,
                probe,
            }
        }
        None => EngineInfo {
            found: false,
            path: String::new(),
            version: String::new(),
            source: String::new(),
            probe: false,
        },
    }
}

fn ffprobe_path(ffmpeg: &Path) -> Option<PathBuf> {
    // ffprobe.exe beside ffmpeg.exe, and ffprobe on PATH.
    if let Some(parent) = ffmpeg.parent() {
        let p = parent.join("ffprobe.exe");
        if p.is_file() {
            return Some(p);
        }
    }
    let mut cmd = Command::new("ffprobe");
    cmd.arg("-version").stdout(Stdio::null()).stderr(Stdio::null());
    hidden(&mut cmd);
    if cmd.status().map(|s| s.success()).unwrap_or(false) {
        return Some(PathBuf::from("ffprobe"));
    }
    None
}

fn parse_clock(s: &str) -> Option<f64> {
    let mut parts = s.trim().split(':');
    let h: f64 = parts.next()?.parse().ok()?;
    let m: f64 = parts.next()?.parse().ok()?;
    let sec: f64 = parts.next()?.parse().ok()?;
    Some(h * 3600.0 + m * 60.0 + sec)
}

/// Duration in seconds. Uses ffprobe when present, else parses ffmpeg's
/// "Duration:" banner. Returns 0.0 when unknown.
pub fn duration_seconds(path: &str) -> f64 {
    if let Some((ffmpeg, _, _)) = locate() {
        if let Some(probe) = ffprobe_path(&ffmpeg) {
            let mut cmd = Command::new(probe);
            cmd.args([
                "-v",
                "error",
                "-show_entries",
                "format=duration",
                "-of",
                "default=nw=1:nk=1",
                path,
            ])
            .stdout(Stdio::piped())
            .stderr(Stdio::null());
            hidden(&mut cmd);
            if let Ok(out) = cmd.output() {
                if let Ok(v) = String::from_utf8_lossy(&out.stdout).trim().parse::<f64>() {
                    if v.is_finite() && v > 0.0 {
                        return v;
                    }
                }
            }
        }
        let mut cmd = Command::new(ffmpeg);
        cmd.args(["-hide_banner", "-i", path])
            .stdout(Stdio::null())
            .stderr(Stdio::piped());
        hidden(&mut cmd);
        if let Ok(out) = cmd.output() {
            let err = String::from_utf8_lossy(&out.stderr);
            if let Some(idx) = err.find("Duration:") {
                let tail = &err[idx + 9..];
                if let Some(tok) = tail.split(',').next() {
                    if let Some(d) = parse_clock(tok) {
                        return d;
                    }
                }
            }
        }
    }
    0.0
}

fn unique_output(candidate: &Path, overwrite: bool) -> PathBuf {
    if overwrite || !candidate.exists() {
        return candidate.to_path_buf();
    }
    let dir = candidate.parent().unwrap_or_else(|| Path::new("."));
    let stem = candidate
        .file_stem()
        .map(|s| s.to_string_lossy().to_string())
        .unwrap_or_else(|| "output".into());
    let ext = candidate
        .extension()
        .map(|s| s.to_string_lossy().to_string())
        .unwrap_or_default();
    for i in 2..2000 {
        let name = if ext.is_empty() {
            format!("{} ({})", stem, i)
        } else {
            format!("{} ({}).{}", stem, i, ext)
        };
        let p = dir.join(name);
        if !p.exists() {
            return p;
        }
    }
    candidate.to_path_buf()
}

#[derive(Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct ConvertRequest {
    pub id: String,
    pub input: String,
    pub output_dir: String,
    pub output_name: String,
    pub duration: f64,
    #[serde(default)]
    pub overwrite: bool,
    pub args: Vec<String>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ConvertResult {
    pub output: String,
    pub size: u64,
    pub ms: u64,
}

pub async fn run(
    app: AppHandle,
    req: ConvertRequest,
    registered: Arc<Mutex<std::collections::HashMap<String, u32>>>,
) -> Result<ConvertResult, String> {
    let (exe, _version, _src) = locate().ok_or_else(|| {
        "ffmpeg not found. Put ffmpeg.exe next to the app exe, or install it on PATH.".to_string()
    })?;

    let input = PathBuf::from(&req.input);
    if !input.is_file() {
        return Err(format!("input file not found: {}", req.input));
    }
    if req.args.iter().any(|a| a.contains('\0') || a.contains('\n') || a.contains('\r')) {
        return Err("invalid character in ffmpeg arguments".into());
    }
    if req.args.len() < 4 {
        return Err("ffmpeg arguments are incomplete".into());
    }
    let has_input = req
        .args
        .windows(2)
        .any(|w| w[0] == "-i" && w[1] == req.input);
    if !has_input {
        return Err("input path is not passed to ffmpeg as its own -i argument".into());
    }

    let dir = PathBuf::from(&req.output_dir);
    std::fs::create_dir_all(&dir).map_err(|e| format!("cannot create output folder: {e}"))?;
    let candidate = dir.join(&req.output_name);
    let output = unique_output(&candidate, req.overwrite);

    let mut args = req.args.clone();
    if let Some(last) = args.last_mut() {
        *last = output.to_string_lossy().to_string();
    }

    let started = Instant::now();
    let job_id = req.id.clone();
    let duration = req.duration;
    let app_bg = app.clone();
    let output_bg = output.clone();

    let size = tauri::async_runtime::spawn_blocking(move || {
        run_blocking(app_bg, job_id, exe, args, output_bg, duration, registered)
    })
    .await
    .map_err(|e| format!("engine task failed: {e}"))??;

    Ok(ConvertResult {
        output: output.to_string_lossy().to_string(),
        size,
        ms: started.elapsed().as_millis() as u64,
    })
}

fn run_blocking(
    app: AppHandle,
    job_id: String,
    exe: PathBuf,
    args: Vec<String>,
    output: PathBuf,
    duration: f64,
    registered: Arc<Mutex<std::collections::HashMap<String, u32>>>,
) -> Result<u64, String> {
    let mut cmd = Command::new(&exe);
    cmd.args(["-nostdin", "-progress", "pipe:1", "-nostats"]);
    cmd.args(&args);
    cmd.stdout(Stdio::piped()).stderr(Stdio::piped());
    hidden(&mut cmd);

    let mut child = cmd.spawn().map_err(|e| format!("cannot start ffmpeg: {e}"))?;
    let pid = child.id();
    if let Ok(mut map) = registered.lock() {
        map.insert(job_id.clone(), pid);
    }

    let stderr = child.stderr.take();
    let tail: Arc<Mutex<VecDeque<String>>> = Arc::new(Mutex::new(VecDeque::new()));
    let tail_bg = tail.clone();
    let reader = std::thread::spawn(move || {
        if let Some(err) = stderr {
            for line in BufReader::new(err).lines().map_while(Result::ok) {
                if let Ok(mut t) = tail_bg.lock() {
                    if t.len() >= 60 {
                        t.pop_front();
                    }
                    t.push_back(line);
                }
            }
        }
    });

    if let Some(stdout) = child.stdout.take() {
        for line in BufReader::new(stdout).lines().map_while(Result::ok) {
            let value = line.split_once('=').map(|(_, v)| v.trim().to_string());
            let Some(value) = value else { continue };
            let seconds = value.parse::<f64>().ok();
            let Some(seconds) = seconds else { continue };
            if duration > 0.0 {
                let p = (seconds / 1_000_000.0 / duration).clamp(0.0, 1.0);
                let _ = app.emit(
                    "engine-progress",
                    serde_json::json!({ "id": job_id, "progress": p }),
                );
            }
        }
    }

    let status = child.wait().map_err(|e| format!("ffmpeg wait failed: {e}"))?;
    let _ = reader.join();
    if let Ok(mut map) = registered.lock() {
        map.remove(&job_id);
    }

    if !status.success() {
        let lines: Vec<String> = tail.lock().map(|t| t.iter().cloned().collect()).unwrap_or_default();
        let tail_text = lines
            .iter()
            .rev()
            .take(8)
            .cloned()
            .collect::<Vec<_>>()
            .into_iter()
            .rev()
            .collect::<Vec<_>>()
            .join("\n");
        return Err(if tail_text.is_empty() {
            format!("ffmpeg exited with {status}")
        } else {
            tail_text
        });
    }

    let meta = std::fs::metadata(&output).map_err(|_| {
        "encoder produced no output file (unsupported combination?)".to_string()
    })?;
    if meta.len() == 0 {
        return Err("encoder wrote an empty file".into());
    }
    Ok(meta.len())
}

pub fn cancel(pid: u32) -> bool {
    let mut cmd = Command::new("taskkill");
    cmd.args(["/PID", &pid.to_string(), "/T", "/F"])
        .stdout(Stdio::null())
        .stderr(Stdio::null());
    hidden(&mut cmd);
    cmd.status().map(|s| s.success()).unwrap_or(false)
}

#[tauri::command]
pub fn engine_info() -> EngineInfo {
    info()
}

#[tauri::command]
pub fn probe_duration(path: String) -> f64 {
    duration_seconds(&path)
}

#[tauri::command]
pub async fn convert(
    app: AppHandle,
    jobs: tauri::State<'_, Jobs>,
    req: ConvertRequest,
) -> Result<ConvertResult, String> {
    let registry = jobs.0.clone();
    run(app, req, registry).await
}

#[tauri::command]
pub fn cancel_job(jobs: tauri::State<'_, Jobs>, id: String) -> bool {
    let pid = jobs.0.lock().ok().and_then(|mut m| m.remove(&id));
    match pid {
        Some(pid) => cancel(pid),
        None => false,
    }
}
