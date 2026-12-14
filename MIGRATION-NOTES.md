# Port notes: web app to Tauri v2

Short record of what moved and why. The original files are in `reference/perchance-2.0/`.

## What changed

| Before (browser / WebAssembly) | Now (Tauri v2 / native) |
|---|---|
| `ffmpeg.wasm` core loaded from a bundle | `ffmpeg.exe` found next to the app exe |
| File objects held in page memory | real paths; bytes read only when needed |
| Hidden `<input type=file>` pickers | native open dialogs (`tauri-plugin-dialog`) |
| Browser download for each result | Rust `save_copy` to the output folder |
| ZIP built from blobs | JSZip, as before, with bytes read through Rust |
| Web Worker pool for the WASM core | process pool of 1 to 6 `ffmpeg` jobs |
| Drag and drop gives `File` objects | shell gives paths; `elementFromPoint` finds the drop target |
| Settings in `localStorage` | the same keys, in the WebView2 profile |

## Files and their state

| File | State |
|---|---|
| `src/app.js` | ported: queue items carry `path` and `outPath`, not `file` and `outBlob` |
| `src/converter.js` | ported: same argument builder, real in/out paths, progress from Rust |
| `src/bridge.js` | new: the only shell-aware file |
| `src/tags.js` | unchanged |
| `src/themes.js` | expanded: 11 themes, shared colour variables |
| `src/dj.js` | unchanged |
| `src/styles.css`, `src/index.html` | small changes: menu bar, output row, theme variables |
| `src/selftest.js` | new |

## Rust commands the page may call

`convert`, `cancel_job`, `probe_duration`, `engine_info`, `pick_files`, `pick_folder_entries`, `scan_paths`, `pick_output_folder`, `default_output_dir`, `save_copy`, `save_bytes`, `read_bytes`, `write_temp_bytes`, `remove_temp`, `file_size`, `open_folder`, `selftest_tone`, `selftest_report`.

Each one checks its paths. `convert` refuses a non-file input, refuses arguments with NUL or newline characters, and requires the input to be its own `-i` argument. `remove_temp` only deletes inside `%TEMP%\flic-flac-2-0`.

## Engine details

- Arguments are passed as a vector to `std::process::Command`. No shell string is built, so a file name or tag cannot inject a command.
- `-nostdin -progress pipe:1 -nostats` are added by Rust. `out_time_us` becomes a progress event.
- The last 60 stderr lines are kept for the error dialog.
- Cancel kills the process tree.
- The output name is decided by Rust: an existing file becomes `name (2).ext`, unless overwrite is on.
- Cover art is written to `%TEMP%` and copied in. A cover already inside the source is copied with `-map 0:v? -c:v copy -disposition:v attached_pic`. Targets without picture support get `-vn`.
