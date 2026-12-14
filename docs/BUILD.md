# Build notes

Two things are built separately: the app shell and the ffmpeg engine. You only need to build the engine again if you want a different FFmpeg version or a different set of codecs. A ready `ffmpeg.exe` sits in `src-tauri/`.

## 1. App shell

### Needs

- Windows 10 or 11 (WebView2 runtime is part of the OS).
- Rust 1.77 or newer with the `x86_64-pc-windows-msvc` toolchain.
- MSVC C++ build tools (Visual Studio Build Tools, "Desktop development with C++").

### Build

From the repository root:

```bash
cargo build --release --manifest-path src-tauri/Cargo.toml
```

Output: `src-tauri/target/release/flic-flac-2-0.exe`.

Tauri also copies `src-tauri/ffmpeg.exe` next to the exe, because the file is listed under `bundle.resources` in `src-tauri/tauri.conf.json`.

### Portable folder

```bash
mkdir "Flic-Flac-2.0"
cp src-tauri/target/release/flic-flac-2-0.exe "Flic-Flac-2.0/Flic-Flac 2.0.exe"
cp src-tauri/ffmpeg.exe "Flic-Flac-2.0/ffmpeg.exe"
```

That is the whole app. Zip the folder and it is ready to ship.

### Installer (optional)

```bash
cargo install tauri-cli --version "^2"
cargo tauri build
```

This makes an NSIS installer for the current user. The build is unsigned unless you add a code-signing certificate.

### Configuration notes

- `build.frontendDist` is `../src`. There is no bundler, no npm step and no dev server.
- `app.windows` is empty. The window is made in `src-tauri/src/lib.rs`, so the self-test can add an init script first.
- The CSP allows the `asset:` protocol for the preview player and for waveform reads. It does not allow `wasm-unsafe-eval` or workers.
- The page gets `core:default` plus `dialog:allow-open`, `dialog:allow-save` and `dialog:allow-message`. All file work goes through app-owned Rust commands.

## 2. FFmpeg engine

The bundled engine is a static, cross-compiled Windows build of FFmpeg 8.0.1. It was built on Ubuntu (WSL2) with `mingw-w64`, so it has no DLL dependencies.

### Needs

Ubuntu 22.04 or newer, plus:

```bash
sudo apt install build-essential nasm pkg-config mingw-w64 git
```

Codec libraries, cross-compiled to Windows and installed under `/opt/ff/prefix`:

- lame 3.100 (`libmp3lame`)
- libogg and libvorbis
- libopus

### Configure

```bash
./configure \
  --prefix=/opt/ff/prefix \
  --cross-prefix=x86_64-w64-mingw32- \
  --arch=x86_64 --target-os=mingw32 --enable-cross-compile \
  --pkg-config=pkg-config --pkg-config-flags=--static \
  --enable-static --disable-shared --disable-autodetect --enable-small \
  --disable-debug --disable-doc --disable-network \
  --disable-ffplay --disable-avdevice --disable-swscale \
  --disable-everything --enable-ffmpeg --disable-ffprobe \
  --extra-cflags=-I/opt/ff/prefix/include \
  --extra-ldflags='-L/opt/ff/prefix/lib -static -static-libgcc' \
  --enable-zlib \
  --enable-libmp3lame --enable-libvorbis --enable-libopus \
  --enable-encoder='libmp3lame,libvorbis,libopus,aac,flac,pcm_s16le,pcm_s24le' \
  --enable-decoder='aac,aac_latm,ac3,eac3,alac,ape,dca,flac,mp1,mp2,mp3,opus,vorbis,wavpack,wmav1,wmav2,wmapro,tta,pcm_s16le,pcm_s16be,pcm_s24le,pcm_s24be,pcm_s32le,pcm_s32be,pcm_f32le,pcm_f32be,pcm_f64le,pcm_u8,pcm_alaw,pcm_mulaw,mjpeg,png,bmp,gif,webp' \
  --enable-parser='aac,aac_latm,ac3,dca,flac,mpegaudio,opus,vorbis' \
  --enable-demuxer='wav,w64,flac,mp3,ogg,mov,matroska,aac,ac3,eac3,dts,asf,avi,flv,mpegts,mpegps,aiff,ape,wv,caf,tta,image2,png_pipe,jpeg_pipe,bmp_pipe,webp_pipe' \
  --enable-muxer='mp3,ogg,opus,flac,wav,ipod,mp4,mov' \
  --enable-bsf=aac_adtstoasc \
  --enable-protocol='file,pipe,data,concat' \
  --enable-filter='aformat,anull,aresample,asetpts,atempo,volume,loudnorm,atrim,afade,channelmap,channelsplit,pan,amix,asplit,anullsrc,apad'
```

Then:

```bash
make -j"$(nproc)"
cp ffmpeg.exe /path/to/FlicFlac-2.0-repo/src-tauri/ffmpeg.exe
```

Why each part:

| Part | Reason |
|---|---|
| `--disable-everything` | keeps the exe at 4.6 MB instead of 80 MB and more |
| `--disable-network` | the app converts local files only; no network code is needed |
| `--disable-ffprobe` | duration comes from the `Duration:` line of `ffmpeg -i` |
| `--disable-swscale` | no video output; pictures are only copied as stream data |
| encoders | exactly the six output formats and the raw PCM targets |
| decoders | every input format the app lists, plus `mjpeg`, `png`, `gif`, `webp` for cover art |
| `loudnorm`, `volume`, `atempo`, `atrim`, `afade`, `pan` | the Options and DJ tools filters |

No `--enable-gpl` flag is used, so the build is LGPL-2.1-or-later.

### Test the engine

```bash
./ffmpeg.exe -version
./ffmpeg.exe -hide_banner -encoders | grep -E "libmp3lame|libvorbis|libopus|aac|flac"
```

## 3. Self-test

```bash
./src-tauri/target/release/flic-flac-2-0.exe --selftest
```

The report is written to `%TEMP%\flic-flac-selftest.json`. Set `FLICFLAC_SELFTEST_OUT` to change the path. Exit code 0 means all six formats passed.
