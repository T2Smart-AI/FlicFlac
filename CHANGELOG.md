# Change log

## 2026 12 13 — 2.0

Full rewrite. The AutoHotkey app is replaced by a Tauri v2 shell with one native `ffmpeg.exe`.

**New**
- One engine for every format: `ffmpeg.exe` replaces `flac.exe`, `lame.exe`, `oggenc.exe`, `oggdec.exe`, `MAC.exe` and `faad.exe`.
- OPUS and M4A output. M4A, AAC, MP4, MKV and WebM input.
- Queue with per-file progress, speed, time left, stop and retry. 1 to 6 parallel jobs.
- Results go next to the source file by default, or to one fixed folder. Save all as ZIP.
- Menu bar: File, Edit, Options, Help.
- Preview player with waveform.
- Audio options: volume, loudness normalize, sample rate, channels, MP3 quality, trim, tempo.
- Auto-tag from MusicBrainz, cover art from the Cover Art Archive, synced lyrics from LRCLIB.
- DJ tools: BPM and key detect, tempo match, trim, silence and CUE split.
- Cover art is kept for MP3, FLAC and M4A output.
- 11 themes: 7 dark, 4 light.
- Portable build: about 8 MB. No installer, no Node.js, no WebAssembly.
- Self-test flag: `--selftest`.

**Removed**
- AutoHotkey source, the INI file and the shell integration.
- The Electron and WebAssembly build.

## 2022 10 28 — 1.11 (last AutoHotkey release)

- Updated the MP3 encoder (`lame.exe`) to version 3.100.1.

Earlier history (1.10 back to 0.10) is in the git history and in the [original repository](https://github.com/T2Smart-AI/FlicFlac).
