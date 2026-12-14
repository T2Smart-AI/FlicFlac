# How to publish this folder as the new FlicFlac repository

This folder is a complete, self-contained repository. It has no git data yet. The steps below put it on GitHub in place of `T2Smart-AI/FlicFlac`.

Pick one option. Option A keeps the old 1.11 history, which is the graceful way.

## Before you start

Check that GitHub is reachable and that you are signed in to the right account:

```bash
git config --global user.name
git config --global user.email
```

If these are empty, set them first.

## Option A — keep the history (recommended)

The old files stay reachable in the git history and a `v1.11` tag marks the last AutoHotkey release.

```bash
# 1. Clone the current repository next to this folder
git clone https://github.com/T2Smart-AI/FlicFlac.git FlicFlac-publish
cd FlicFlac-publish

# 2. Mark the last 1.11 state
git tag -a v1.11 -m "FlicFlac 1.11 - last AutoHotkey release"
git push origin v1.11

# 3. Remove the old tracked files, keep .git
git rm -r --cached .
git clean -fxd

# 4. Copy in the prepared 2.0 tree (note the trailing /. )
cp -r /path/to/FlicFlac-2.0-repo/. .

# 5. Commit and push
git add -A
git commit -m "Flic-Flac 2.0: Tauri v2 shell with a native ffmpeg engine"
git push origin master
```

## Option B — fresh history

Use this only if you do not care about the 1.11 commits. The old repository content is then gone, so make a backup first.

```bash
cd FlicFlac-2.0-repo
git init -b master
git add -A
git commit -m "Flic-Flac 2.0"
git remote add origin https://github.com/T2Smart-AI/FlicFlac.git
git push --force origin master
```

## After the push

1. **Description**: `Tiny portable audio converter for Windows — WAV, FLAC, MP3, OGG, OPUS, M4A. Tauri v2 + ffmpeg.`
2. **Topics**: `audio`, `converter`, `ffmpeg`, `tauri`, `windows`, `mp3`, `flac`, `portable`.
3. **Releases**: make a release tagged `v2.0`, upload a zip of `release/Flic-Flac-2.0/`, and paste the top of `CHANGELOG.md` as the notes.
4. **Old binaries**: the 1.11 repo root held `FlicFlac.ahk`, `flac.exe`, `lame.exe`, `oggenc.exe`, `oggdec.exe`, `MAC.exe`, `faad.exe`, `Compile.ahk`, `FlicFlac.ini`, `Screenshot.png` and `icons/`. They are not in the 2.0 tree. They remain in the history (Option A) or in the old release page.
5. **Keep the 1.11 download link** in the old release notes, if people still use it.

## What goes to GitHub

- Text and source: everything except `src-tauri/target/` and `src-tauri/gen/` (see `.gitignore`).
- Binaries: `src-tauri/ffmpeg.exe` (4.6 MB) and `release/Flic-Flac-2.0/` (8 MB) are committed on purpose. Both are far below the 100 MB file limit.
- If you prefer not to keep binaries in git, delete `release/` from the commit and attach the zip to the GitHub release instead. Keep `src-tauri/ffmpeg.exe`, because the build copies it into the bundle.
