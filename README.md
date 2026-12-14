# FliC-FlaC 2.0

**Tiny portable audio converter for Windows.** One small exe, one ffmpeg engine, no install, no internet needed to convert.

![version](https://img.shields.io/badge/version-2.0-6fb6c6)
![platform](https://img.shields.io/badge/platform-Windows%2010%20%2F%2011-2b3a4a)
![license](https://img.shields.io/badge/license-MIT-7a8a6a)

![The FliC-FlaC 2.0 window](release/Flic-Flac-2.0/screenshot.png)

FliC-FlaC converts WAV, FLAC, MP3, OGG, APE, M4A, AAC and video files into WAV, FLAC, MP3, OGG, OPUS or M4A. Drop files or folders, pick a format, press convert. Files land next to their source by default.

Version 2.0 is a full rewrite of the AutoHotkey original. The shell is Tauri v2 (Windows WebView2). The engine is a real `ffmpeg.exe`. There is no browser engine to download and no WebAssembly to load.

---

## Download and run

1. Open the folder [`release/Flic-Flac-2.0`](release/Flic-Flac-2.0).
2. Copy the whole folder to any place you like.
3. Run `Flic-Flac 2.0.exe`.

Keep `ffmpeg.exe` in the same folder as the app exe. Nothing is installed. The app writes working files to `%TEMP%\flic-flac-2-0`, and it keeps its settings in the WebView2 app data folder.

| File | Size | Role |
|---|---|---|
| `Flic-Flac 2.0.exe` | 3.4 MB | app shell (uses the WebView2 runtime that ships with Windows 10/11) |
| `ffmpeg.exe` | 4.6 MB | audio engine (custom lean FFmpeg 8.0.1 build) |
| `screenshot.png` | 0.2 MB | the picture at the top of this page |

The portable folder is about 8 MB.

---

## Features

- **Six output formats**: WAV, FLAC, MP3, OGG, OPUS, M4A.
- **Many inputs**: WAV, FLAC, MP3, OGG, OPUS, APE, M4A, AAC, WMA and AIFF. Video files (MP4, MKV, WebM, MOV, AVI, FLV, TS) lose the picture and keep the audio.
- **Drag and drop**: drop files or folders on the window, or straight on a format card.
- **Queue**: a progress bar for each file, a bar for the whole batch, and a stop button. Press **convert now** again to retry the files that failed.
- **Parallel jobs**: 1 to 6 ffmpeg processes at the same time.
- **Tags**: title, artist, album kept on write. Auto-tag lookup from MusicBrainz and cover art from the Cover Art Archive. Synced lyrics (`.lrc`) from LRCLIB. All keyless.
- **Cover art**: a cover inside the source is copied to MP3, FLAC and M4A output.
- **Audio options**: volume, loudness normalize, sample rate, channels, MP3 quality, trim, tempo change.
- **DJ tools**: BPM and key detect, tempo match on convert, trim, silence split and CUE split.
- **Preview player** with waveform, before you convert.
- **Output control**: next to the source file (default), or one fixed folder. Save all results as one ZIP.
- **Menu bar**: File, Edit, Options, Help. Same actions as the F8 / right-click menu.
- **11 colour themes**: 7 dark and 4 light, each with its own palette.
- **Self-test**: `Flic-Flac 2.0.exe --selftest` converts a tone to all six formats and checks the output.

---

## Formats

| Input | Output |
|---|---|
| WAV | WAV, FLAC, MP3, OGG, OPUS, M4A |
| FLAC | WAV, FLAC, MP3, OGG, OPUS, M4A |
| MP3 | WAV, FLAC, MP3 (new bitrate), OGG, OPUS, M4A |
| OGG | WAV, FLAC, MP3, OGG, OPUS, M4A |
| APE | WAV, FLAC, MP3, OGG, OPUS, M4A |
| M4A, AAC | WAV, FLAC, MP3, OGG, OPUS, M4A |
| OPUS, WMA, AIFF | WAV, FLAC, MP3, OGG, OPUS, M4A |
| MP4, MKV, WebM, MOV, AVI, FLV, TS | WAV, FLAC, MP3, OGG, OPUS, M4A |

APE output is not supported: FFmpeg has no Monkey's Audio encoder. APE input works.

---

## How to convert

**Method 1 — format card**

1. Pick a format card.
2. Press **add files** or **add folder**, or drop files on the card.
3. Press **convert now**.

**Method 2 — drop on the window**

Drop files or folders on the window, then pick a format and press convert.

**Method 3 — menu**

Press **F8**, right-click, or use the top menu bar.

A source file that would be overwritten (same folder, same format) is written as `name (converted).ext` instead, so the original stays safe.

---

## Output folder

By default, each result is written to the folder of its source file. To use one fixed folder instead:

- **File › Output folder…**, or
- the **choose folder…** button in the "output goes to" row.

The row shows the current mode: `output: next to source` or `output: <folder>`. **File › Save all as ZIP…** packs the results of the queue into one archive.

---

## The engine

The app starts `ffmpeg.exe` with an argument list (never a shell string), reads progress from `-progress pipe:1`, and stops the process tree on cancel.

Lookup order for the engine:

1. `FLICFLAC_FFMPEG` environment variable (full path).
2. `ffmpeg.exe` next to the app exe (the portable layout).
3. `resources\ffmpeg.exe` next to the app exe (installer layout).
4. `bin\ffmpeg.exe` next to the app exe.
5. `ffmpeg` on `PATH`.

If no engine is found, the app says where to put `ffmpeg.exe`. The log panel shows the engine path and version.

The bundled build is small on purpose: it enables only the demuxers, decoders, filters, encoders and muxers this app calls. See [`docs/BUILD.md`](docs/BUILD.md) for the exact configure line. Any full FFmpeg build also works, as long as it has `libmp3lame`, `libvorbis`, `libopus` and the native `aac` encoder.

---

## Build from source

Needs Rust 1.77 or newer and the MSVC C++ build tools. WebView2 is part of Windows 10 and 11.

```bash
cargo build --release --manifest-path src-tauri/Cargo.toml
```

The exe lands in `src-tauri/target/release/flic-flac-2-0.exe`. Tauri copies `ffmpeg.exe` next to it, because the file is listed under `bundle.resources`.

Installer (optional, needs the Tauri CLI):

```bash
cargo install tauri-cli --version "^2"
cargo tauri build
```

Full notes, including how the engine was built: [`docs/BUILD.md`](docs/BUILD.md).

---

## Self-test

```bash
./src-tauri/target/release/flic-flac-2-0.exe --selftest
```

The app starts, writes a 1 s tone, converts it to MP3, FLAC, WAV, OGG, M4A and OPUS through the same code path as the UI, checks each file signature, writes a JSON report to `%TEMP%\flic-flac-selftest.json` and exits with code 0 or 1. Set `FLICFLAC_SELFTEST_OUT` to change the report path.

---

## Repository layout

```
.
├─ src/                    the UI: index.html, src/*.js, vendor/jszip, icon.png
│  ├─ src/bridge.js        the only file that talks to the shell
│  ├─ src/converter.js     ffmpeg arguments, job pool, progress
│  ├─ src/app.js           queue, menus, dialogs, preview, themes hook-up
│  ├─ src/tags.js          MusicBrainz, Cover Art Archive, LRCLIB
│  ├─ src/dj.js            BPM/key detect, split, DSP helpers
│  ├─ src/themes.js        11 themes
│  └─ src/selftest.js      self-test entry
├─ src-tauri/              the Rust shell
│  ├─ src/lib.rs           window, command list, self-test entry
│  ├─ src/ffmpeg.rs        engine lookup, progress, cancel
│  ├─ src/files.rs         dialogs, folder scan, byte transfer, temp files
│  ├─ capabilities/        what the page may call
│  └─ ffmpeg.exe           engine that is bundled with the build
├─ release/Flic-Flac-2.0/  ready portable build (app exe, ffmpeg.exe, screenshot.png)
├─ reference/              the original 2.0 web-app source, before the port
├─ docs/                   build notes and publishing steps
├─ LICENSE
└─ CHANGELOG.md
```

The page gets only `core:default` and the three dialog permissions. It has no filesystem plugin. Read, write, delete, scan and save all go through app-owned Rust commands, and each command checks the path before use.

---

## Upgrading from 1.11

Version 1.11 was an AutoHotkey app that called `flac.exe`, `lame.exe`, `oggenc.exe`, `oggdec.exe`, `MAC.exe` and `faad.exe`. Version 2.0 replaces all six with one `ffmpeg.exe`.

- No INI file. Settings are stored in the app data folder.
- No shell integration. Use the window or a shortcut.
- New formats: OPUS and M4A output, plus M4A, AAC and video input.
- Results default to the source folder instead of asking for a folder.
- The old 1.11 files stay in the git history and in the `v1.11` tag.

---

## Credits

- **FliC-FlaC 1.x** — Danny Ben Shitrit ([DannyBen/FlicFlac](https://github.com/DannyBen/FlicFlac)). The idea, the format set, the look and the MIT license come from there.
- **Format icons** — Jastria Rahmat (ijash).
- **FFmpeg** — the FFmpeg developers. The bundled build is LGPL-2.1-or-later; it has no GPL parts.
- **JSZip** — Stuart Knightley and contributors, MIT.
- **Tauri** — the Tauri contributors, Apache-2.0 / MIT.
- **Lookup services** — MusicBrainz, Cover Art Archive, LRCLIB. Free and keyless.

## License

MIT. See [LICENSE](LICENSE). The bundled `ffmpeg.exe` keeps its own license (LGPL-2.1-or-later).
