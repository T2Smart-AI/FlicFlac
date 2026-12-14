# reference/perchance-2.0

This folder holds the original source of the FliC-FlaC 2.0 web app, taken out of the published page before the Tauri port. It is here for provenance: it shows where `../../src` came from.

| File | Role |
|---|---|
| `src/app.js` | queue, format cards, dialogs, theme switch |
| `src/converter.js` | WebAssembly ffmpeg arguments and job pool |
| `src/dj.js` | BPM and key detect, split, DSP |
| `src/tags.js` | MusicBrainz, Cover Art Archive, LRCLIB |
| `src/themes.js` | the theme list |
| `src/styles.css` | layout and colours |
| `main.pjs` | the page metadata of the original generator |

The port kept the UI logic and the ffmpeg argument builder. It replaced the WebAssembly engine and the browser file access with real paths, a native `ffmpeg.exe` and small Rust commands. See `../../MIGRATION-NOTES.md` for the mapping.

These files are not built and not used by the app. They are read-only reference. You can delete this folder without any effect on the build.
