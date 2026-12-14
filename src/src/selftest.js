// Hidden end-to-end check: the page calls the same converter.js path as the UI,
// Rust runs the real ffmpeg.exe, and the result goes back to the shell.
import { convertOne, ensureFFmpeg, probeDuration } from './converter.js';
import { readBytes } from './bridge.js';

const invoke = window.__TAURI__.core.invoke;

const ascii = (bytes, at, len) => String.fromCharCode(...bytes.slice(at, at + len));

const TARGETS = [
  { format: 'MP3', mp3Kbps: 192, magic: (b) => b[0] === 0x49 || b[0] === 0xff, name: 'id3/frame' },
  { format: 'FLAC', flacLevel: 5, magic: (b) => ascii(b, 0, 4) === 'fLaC', name: 'fLaC' },
  { format: 'WAV', magic: (b) => ascii(b, 0, 4) === 'RIFF', name: 'RIFF' },
  { format: 'OGG', oggQuality: 5, magic: (b) => ascii(b, 0, 4) === 'OggS', name: 'OggS' },
  { format: 'M4A', aacBitrate: 192, magic: (b) => ascii(b, 4, 4) === 'ftyp', name: 'ftyp' },
  { format: 'OPUS', opusBitrate: 128, magic: (b) => ascii(b, 0, 4) === 'OggS', name: 'OggS' },
];

export async function run() {
  const result = { ok: false, mode: 'tauri+ffmpeg', checks: [], formats: [] };
  try {
    const tone = await invoke('selftest_tone');
    result.input = tone.wav;
    result.inputSize = tone.size;

    const info = await ensureFFmpeg();
    result.engine = info;
    result.checks.push('engine=' + info.version + ' from ' + info.source);

    result.duration = await probeDuration(tone.wav);
    result.checks.push('probe=' + result.duration.toFixed(2) + 's');

    let allOk = true;
    let first = null;
    for (const t of TARGETS) {
      const progress = { max: 0 };
      const out = await convertOne(
        { path: tone.wav, name: 'selftest tone.wav' },
        {
          format: t.format,
          mp3Kbps: t.mp3Kbps,
          flacLevel: t.flacLevel,
          oggQuality: t.oggQuality,
          aacBitrate: t.aacBitrate,
          opusBitrate: t.opusBitrate,
          outputDir: tone.outDir,
          duration: result.duration,
          overwrite: true,
        },
        (p) => { if (p > progress.max) progress.max = p; }
      );
      if (!first) first = out;
      const bytes = new Uint8Array(await readBytes(out.outPath));
      const magicOk = bytes.length > 8 && t.magic(bytes);
      const sizeOk = out.size > 500 && bytes.length === out.size;
      allOk = allOk && magicOk && sizeOk;
      result.formats.push({
        format: t.format,
        file: out.outFileName,
        size: out.size,
        ms: out.ms,
        magic: magicOk ? t.name : 'BAD',
        progress: Math.round(progress.max * 100),
      });
      result.checks.push(t.format + ' ' + out.size + 'B ' + out.ms + 'ms ' + (magicOk ? t.name : 'BAD'));
    }

    result.output = first.outPath;
    result.size = first.size;
    result.ms = first.ms;
    result.command = first.cmd;
    result.ok = allOk;
  } catch (e) {
    result.error = String((e && e.message) || e);
  }
  try {
    await invoke('selftest_report', { ok: !!result.ok, payload: JSON.stringify(result) });
  } catch (e) {
    console.error('selftest_report failed', e);
  }
}
