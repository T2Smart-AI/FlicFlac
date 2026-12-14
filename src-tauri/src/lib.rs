// App entry: one window, the native dialog plugin, and the command surface.
// `--selftest` or FLICFLAC_SELFTEST=1 starts a hidden run that converts a
// generated 1 s tone through the real UI code path, writes a JSON result and
// exits with 0 (pass) or 1 (fail).

mod ffmpeg;
mod files;

use std::collections::HashMap;
use std::sync::{Arc, Mutex};

#[derive(Default, Clone)]
pub struct Jobs(pub Arc<Mutex<HashMap<String, u32>>>);

pub fn run() {
    let selftest = std::env::args().any(|a| a == "--selftest")
        || std::env::var("FLICFLAC_SELFTEST").is_ok();

    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .manage(Jobs::default())
        .invoke_handler(tauri::generate_handler![
            ffmpeg::engine_info,
            ffmpeg::probe_duration,
            ffmpeg::convert,
            ffmpeg::cancel_job,
            files::pick_files,
            files::pick_folder_entries,
            files::scan_paths,
            files::remove_temp,
            files::pick_output_folder,
            files::default_output_dir,
            files::save_copy,
            files::save_bytes,
            files::read_bytes,
            files::write_temp_bytes,
            files::file_size,
            files::open_folder,
            files::selftest_tone,
            files::selftest_report
        ])
        .setup(move |app| {
            let mut win = tauri::WebviewWindowBuilder::new(
                app,
                "main",
                tauri::WebviewUrl::App("index.html".into()),
            )
            .title("FliC-FlaC 2.0")
            .inner_size(1320.0, 920.0)
            .min_inner_size(980.0, 640.0)
            .background_color(tauri::window::Color(13, 17, 23, 255))
            .resizable(true);

            if selftest {
                // WebView2 may not start the page for a hidden window, so the
                // self-test window stays visible.
                win = win.initialization_script("window.__FLICFLAC_SELFTEST__ = true;");
                let handle = app.handle().clone();
                std::thread::spawn(move || {
                    std::thread::sleep(std::time::Duration::from_secs(120));
                    let target = std::env::var("FLICFLAC_SELFTEST_OUT").unwrap_or_else(|_| {
                        std::env::temp_dir()
                            .join("flic-flac-selftest.json")
                            .to_string_lossy()
                            .to_string()
                    });
                    let _ = std::fs::write(
                        &target,
                        "{\"ok\":false,\"error\":\"self-test timed out\"}",
                    );
                    handle.exit(1);
                });
            }

            win.build()?;
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running FliC-FlaC 2.0");
}
