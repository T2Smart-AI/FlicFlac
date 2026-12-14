# FliC-FlaC 2.0 — faithful re-creation of FlicFlac 1.11

Source studied: `scratch/src_orig/FlicFlac.ahk` (AutoHotkey, 1000 lines), `FlicFlac.ini`, README, Screenshot.
Original GUI: big "Select or Drop Files" button + 5 radio targets (FLAC/WAV/MP3/OGG/APE), checkboxes Delete-input + Always-on-top, gear menu (MP3 presets, shell integration, INI, About), single marquee progress bar (LockGui/UpdateProgress), custom Yes/No/Yes-to-All/No-to-All dialogs, INI persistence, context-menu single-file mode.

## Reverse-engineered conversion map (from GetCommandLine)
Native one-step: WAV2MP3 (lame), MP32WAV, FLAC2WAV, WAV2FLAC, WAV2OGG, FLAC2OGG, OGG2WAV, WAV2APE/APE2WAV (MAC), M4A/AAC2WAV (faad).
Hybrids (temp `~FlicFlacTmp.wav`): FLAC/MP3/OGG/APE/M4A/AAC cross products + MP32MP3 via copy+re-encode.
Options: Lame CBR `-b kbps` / VBR `-v -V level -b min -B max` + `--add-id3v2 --ta artist --ty year --tt title`; flac `-f` / `-f -d`; ogg `-q quality -a artist -d year -t title`; MAC `-c level` / `-d`.

## Web faithful mapping (`src/converter.js:buildArgs`)
Same option surface, one FFmpeg pass (no temp file):
WAV pcm_s16le · FLAC `-compression_level 0-8` · MP3 libmp3lame CBR/VBR `-q:a 0-9` + id3v2 + metadata · OGG libvorbis `-q:a 0-10` · M4A aac +faststart · OPUS libopus (NEW).
APE: decode supported (import .ape, convert to anything); encode is NOT available in any browser FFmpeg build, so the app intercepts APE output with an honest dialog pointing at desktop FlicFlac / FLAC instead.
Tags: title=filename, year=current year, artist=config — same as original.
Batch semantics kept: overwrite confirm (Yes/YesToAll/No/NoToAll), delete-input confirm (same 4-way), abortOnError, suppressErrors, skip-list at end, engine log = classic Log.log, config export/import = Open-INI.

## Improved / new
Outputs M4A + OPUS, sample-rate/channels/volume/loudnorm, MP3 preset menu incl. Custom, per-file hue progress + global rainbow progress (both striped+animated), parallel-safe sequential queue, folder drop with recursive expand, waveform preview, ZIP batch download, auto-download toggle, dark studio theme, responsive, F8/right-click menu, localStorage persistence.
11 color themes (src/themes.js): each with its own palette, page/panel/text/accent vars, per-format card colors, per-theme logo, and personalised wandering music sprites (notes, clefs, instruments) drifting behind the UI.

## Analysis notes (TAudioConverter-master.zip, Delphi/GPL)
Model copied where browsers allow: one encoder instance per file run in parallel (TAC: up to 16, browsers: pool of 1-3 FFmpeg wasm workers), encoder profiles (MP3 CBR/VBR presets, FLAC levels, AAC VBR), keep-tags + artwork copy (TAC TagReader/ArtworkExtractor becomes -map_metadata 0 + attached_pic with retry-without-art fallback), video-file input (TAC converts video too), trimmer (start/end), CUE-sheet splitting (TAC/Flacon CueParser becomes parseCue + slice to queue), silence splitting (shntool-style energy gate).
Deliberately NOT ported (not feasible honestly in a static web build): stems/Demucs/UVR (GPU models, GB downloads), CD ripping (no disc access), yt-dlp (server-side downloading), AcoustID fingerprint submit (needs an app key and has no stable browser Chromaprint build — keyless MusicBrainz text search instead).

## Files
- `index.html` — body-only app shell
- `src/styles.css` — theme + animated bars
- `src/app.js` — queue/UI/dialogs/tag + DJ dialogs
- `src/tags.js` — keyless MusicBrainz + Cover Art Archive + LRCLIB
- `src/dj.js` — BPM/key detect, silence + CUE split, WAV encode
- `src/converter.js` — FFmpeg engine (single-thread core, jsdelivr, blob-wrapped worker)
- `main.pjs` — $meta + preset/format lists
