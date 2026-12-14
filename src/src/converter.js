// FliC-FlaC 2.0 — conversion engine on a native ffmpeg binary.
// Same public surface as the old ffmpeg.wasm build, but files stay on disk:
// ffmpeg reads the real input path and writes the real output path, so no
// audio is ever loaded into the page or into WASM memory.

import {
  engineInfo,
  onEngineProgress,
  runConvert,
  removeTemp,
  cancelJob,
  writeTemp,
  probeDuration as nativeProbe,
} from './bridge.js';

let logFn = (...a) => console.log(...a);
export function setLogger(fn) { logFn = fn; }
function log(...a) { try { logFn(...a); } catch {} }

export function extOf(name) {
  const m = /\.([a-z0-9]+)$/i.exec(name || '');
  return (m ? m[1] : '').toLowerCase();
}

const IN_OK = new Set(['wav','wave','flac','mp3','ogg','oga','opus','ape','m4a','aac','mp4','m4b','wma','aiff','aif','aifc','webm','mkv','mov','avi','m4v','3gp','flv','mpg','mpeg','ts','mts','vob']);
export const VIDEO_EXTS = new Set(['mp4','m4b','m4v','mov','mkv','avi','webm','3gp','flv','mpg','mpeg','ts','mts','vob']);
export function isVideoInput(name) { return VIDEO_EXTS.has(extOf(name)); }
export function isSupportedInput(name) {
  const e = extOf(name);
  if (IN_OK.has(e)) return true;
  // allow anything ffmpeg might still decode; warn only
  return true;
}

export function mimeForExt(ext) {
  ext = (ext || '').toLowerCase();
  if (ext === 'mp3') return 'audio/mpeg';
  if (ext === 'ogg' || ext === 'oga') return 'audio/ogg';
  if (ext === 'opus') return 'audio/ogg';
  if (ext === 'wav') return 'audio/wav';
  if (ext === 'flac') return 'audio/flac';
  if (ext === 'm4a' || ext === 'aac' || ext === 'mp4') return 'audio/mp4';
  if (ext === 'ape') return 'audio/x-ape';
  return 'audio/*';
}

// Build ffmpeg args — mirrors FlicFlac.ini options, modernised.
// OGG and OPUS containers cannot hold attached pictures, so art goes only here.
export const ART_FORMATS = new Set(['MP3', 'FLAC', 'M4A']);

function clean(v) {
  return String(v).replace(/[\r\n]+/g, ' ').trim();
}

export function buildArgs(o) {
  // o: { inPath, outPath, format, mp3Mode, mp3Kbps, vbrLevel,
  //      oggQuality, flacLevel, aacBitrate, opusBitrate, sampleRate, channels, volume,
  //      artist, title, year, album, bpm, key, normalize, stripVideo, preserveTags,
  //      artPath, tempoRatio, trimStart, trimEnd }
  const F = (o.format || 'MP3').toUpperCase();
  const a = ['-hide_banner', '-y', '-i', o.inPath];
  const artOk = ART_FORMATS.has(F);
  const newArt = !!(o.artPath && artOk);
  const keepArt = !!(o.keepArt && artOk && !newArt);
  if (newArt) {
    a.push('-i', o.artPath);
    a.push('-map', '0:a', '-map', '1', '-c:v', 'copy', '-disposition:v', 'attached_pic');
  } else if (keepArt) {
    // carry over the cover that sits inside the source; '?' keeps it optional
    a.push('-map', '0:a', '-map', '0:v?', '-c:v', 'copy', '-disposition:v', 'attached_pic');
  } else {
    // No cover: drop all video streams, attached pictures included. The lean
    // engine has no png/jpeg/theora/h264 encoders, so a selected attached
    // picture made ffmpeg fail with "Encoder not found".
    a.push('-vn');
  }
  if (o.preserveTags) a.push('-map_metadata', '0');
  if (o.sampleRate && +o.sampleRate > 0) a.push('-ar', String(o.sampleRate));
  if (o.channels === '1' || o.channels === 1) a.push('-ac', '1');
  else if (o.channels === '2' || o.channels === 2) a.push('-ac', '2');

  const filters = [];
  if (o.normalize) filters.push('loudnorm=I=-16:TP=-1.5:LRA=11');
  if (o.tempoRatio && Math.abs(+o.tempoRatio - 1) > 0.0005) {
    let r = +o.tempoRatio;
    const chain = [];
    while (r > 2.0) { chain.push('atempo=2.0'); r /= 2; }
    while (r < 0.5) { chain.push('atempo=0.5'); r *= 2; }
    chain.push('atempo=' + r.toFixed(4));
    filters.push(chain.join(','));
  }
  if (o.volume && +o.volume !== 100) filters.push('volume=' + (+o.volume / 100).toFixed(3));
  if (filters.length) a.push('-filter:a', filters.join(','));
  if (o.trimStart != null && +o.trimStart > 0) a.push('-ss', String(+o.trimStart));
  if (o.trimEnd != null && +o.trimEnd > 0 && +o.trimEnd > (+o.trimStart || 0)) a.push('-to', String(+o.trimEnd));

  const meta = [];
  if (o.title) meta.push('-metadata', 'title=' + clean(o.title));
  if (o.artist) meta.push('-metadata', 'artist=' + clean(o.artist));
  if (o.album) meta.push('-metadata', 'album=' + clean(o.album));
  if (o.year) meta.push('-metadata', 'date=' + clean(o.year));
  if (o.bpm) meta.push('-metadata', 'BPM=' + clean(o.bpm));
  if (o.key) meta.push('-metadata', 'initialkey=' + clean(o.key));

  if (F === 'WAV') {
    a.push('-c:a', 'pcm_s16le', ...meta, o.outPath);
  } else if (F === 'FLAC') {
    const lvl = Math.max(0, Math.min(8, +o.flacLevel ?? 5));
    a.push('-c:a', 'flac', '-compression_level', String(lvl), ...meta, o.outPath);
  } else if (F === 'MP3') {
    if ((o.mp3Mode || 'CBR').toUpperCase() === 'VBR') {
      const q = Math.max(0, Math.min(9, +o.vbrLevel ?? 4));
      a.push('-c:a', 'libmp3lame', '-q:a', String(q), ...meta, '-id3v2_version', '3', o.outPath);
    } else {
      a.push('-c:a', 'libmp3lame', '-b:a', (o.mp3Kbps || 192) + 'k', ...meta, '-id3v2_version', '3', o.outPath);
    }
  } else if (F === 'OGG') {
    const q = Math.max(0, Math.min(10, +o.oggQuality ?? 5));
    a.push('-c:a', 'libvorbis', '-q:a', String(q), ...meta, o.outPath);
  } else if (F === 'OPUS') {
    a.push('-c:a', 'libopus', '-b:a', (o.opusBitrate || 128) + 'k', ...meta, o.outPath);
  } else if (F === 'M4A') {
    a.push('-c:a', 'aac', '-b:a', (o.aacBitrate || 192) + 'k', ...meta, '-movflags', '+faststart', o.outPath);
  } else if (F === 'APE') {
    // Native ffmpeg builds have no Monkey's Audio encoder; the caller warns.
    a.push('-c:a', 'ape', ...meta, o.outPath);
  } else {
    a.push('-c:a', 'copy', ...meta, o.outPath);
  }
  return a;
}

export function cmdPreview(args) {
  return 'ffmpeg ' + args.map((s) => (/\s/.test(s) ? '"' + s.replace(/"/g, '\\"') + '"' : s)).join(' ');
}

// ---------- worker pool (limits how many ffmpeg processes run at once) ----------
let maxInstances = 2;
let active = 0;
export function setMaxInstances(n) {
  maxInstances = Math.max(1, Math.min(6, n | 0 || 1));
  log('$ pool size = ' + maxInstances);
}
export function poolStatus() {
  return { total: active, busy: active, max: maxInstances };
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function acquire() {
  while (active >= maxInstances) await sleep(60);
  active++;
}
function release() { active = Math.max(0, active - 1); }

// ---------- engine ----------
let engine = null;
export async function ensureFFmpeg(onStatus) {
  if (engine && engine.found) return engine;
  try { onStatus && onStatus('checking ffmpeg engine…'); } catch {}
  const info = await engineInfo();
  if (!info || !info.found) {
    throw new Error(
      'ffmpeg was not found. Put ffmpeg.exe next to Flic-Flac 2.0.exe (portable), ' +
      'or install ffmpeg on PATH.'
    );
  }
  engine = info;
  log('$ engine: ' + info.version + ' · ' + info.source);
  log('$ engine path: ' + info.path);
  return info;
}
export async function engineState() {
  try { return await engineInfo(); } catch { return { found: false }; }
}

export async function probeDuration(job) {
  const p = typeof job === 'string' ? job : job && job.path;
  if (!p) return 0;
  try { return await nativeProbe(p); } catch { return 0; }
}

// ---------- progress fan-out ----------
const progressSinks = new Map();
const activeIds = new Set();
let wired = false;
function wireProgress() {
  if (wired) return;
  wired = true;
  onEngineProgress((payload) => {
    const sink = progressSinks.get(payload && payload.id);
    if (sink) { try { sink(payload.progress); } catch {} }
  });
}

function safeName(s) {
  return String(s).replace(/[^\w.\-()\[\] ]+/g, '_').slice(0, 120);
}

function pathJoin(dir, name) {
  const sep = dir && (dir.includes('\\') || !dir.includes('/')) ? '\\' : '/';
  return String(dir).replace(/[\\/]+$/, '') + sep + name;
}

function dirOf(p) {
  const s = String(p || '');
  const i = Math.max(s.lastIndexOf('/'), s.lastIndexOf('\\'));
  return i > 0 ? s.slice(0, i) : '.';
}
function sameFolder(a, b) {
  const clean = (v) => String(v || '').replace(/[\\/]+/g, '/').replace(/\/+$/, '').toLowerCase();
  return clean(a) === clean(dirOf(b));
}

function friendly(msg) {
  const s = String(msg || '').replace(/^Error:\s*/, '').trim();
  if (/No such file or directory/i.test(s)) return 'input file is gone or unreadable';
  if (/Invalid data found|Invalid argument/i.test(s)) return 'ffmpeg cannot decode this file (damaged or unsupported) — ' + s.split('\n').slice(-2).join(' ');
  if (/does not contain any stream|matches no streams/i.test(s)) return 'that file has no audio stream';
  return s;
}

export async function convertOne(entry, opts, onProg) {
  const path = entry && (typeof entry === 'string' ? entry : entry.path);
  if (!path) throw new Error('no input path');
  const name = (entry && entry.name) || String(path).split(/[\\/]/).pop() || 'audio';
  const info = await ensureFFmpeg(opts.onStatus);

  const F = (opts.format || 'MP3').toUpperCase();
  const outExt = F === 'M4A' ? 'm4a' : (opts.format || 'mp3').toLowerCase();
  const base = name.replace(/\.[^.]+$/, '') || 'audio';
  const outDir = opts.outputDir || dirOf(path);
  let outName = safeName(base) + '.' + outExt;
  // never overwrite the source file when folder and format stay the same
  if (sameFolder(outDir, path) && extOf(name) === outExt) outName = safeName(base) + ' (converted).' + outExt;

  const title = opts.titleAuto === false ? (opts.title || '') : base;
  let artPath = '';
  if (opts.artBytes && ART_FORMATS.has(F)) {
    try {
      artPath = await writeTemp(
        'art_' + Math.random().toString(36).slice(2) + '.' + (opts.artMime === 'image/png' ? 'png' : 'jpg'),
        opts.artBytes
      );
    } catch (e) {
      log('$ artwork temp file failed: ' + friendly(e));
    }
  }

  const args = buildArgs({
    inPath: path,
    outPath: pathJoin(outDir, outName),
    format: F,
    mp3Mode: opts.mp3Mode,
    mp3Kbps: opts.mp3Kbps,
    vbrLevel: opts.vbrLevel,
    oggQuality: opts.oggQuality,
    flacLevel: opts.flacLevel,
    opusBitrate: opts.opusBitrate,
    aacBitrate: opts.aacBitrate,
    sampleRate: opts.sampleRate,
    channels: opts.channels,
    volume: opts.volume,
    normalize: opts.normalize,
    title: (opts.title ?? title) || base,
    artist: opts.artist,
    album: opts.album,
    year: opts.year,
    bpm: opts.bpm,
    key: opts.key,
    preserveTags: opts.preserveTags,
    artPath: artPath || undefined,
    keepArt: !!opts.keepArt && !isVideoInput(name),
    tempoRatio: opts.tempoRatio,
    trimStart: opts.trimStart,
    trimEnd: opts.trimEnd,
  });

  const id = 'job_' + Math.random().toString(36).slice(2, 10);
  activeIds.add(id);
  wireProgress();
  if (onProg) progressSinks.set(id, (p) => onProg(Math.max(0, Math.min(1, p))));
  try { onProg && onProg(0.02); } catch {}

  log('$ ' + cmdPreview(args) + '   # ' + name);
  await acquire();
  try {
    const res = await runConvert({
      id,
      input: path,
      outputDir: outDir,
      outputName: outName,
      duration: opts.duration || 0,
      overwrite: !!opts.overwrite,
      args,
    });
    try { onProg && onProg(1); } catch {}
    const outFile = res.output || pathJoin(outDir, outName);
    const outFileName = outFile.split(/[\\/]/).pop();
    log('ok: ' + name + ' → ' + outFileName + ' (' + res.size + ' B, ' + res.ms + 'ms)');
    return {
      outPath: outFile,
      outFileName,
      size: res.size,
      ms: res.ms,
      cmd: cmdPreview(args),
      engine: info.version,
    };
  } catch (e) {
    throw new Error(friendly(e));
  } finally {
    progressSinks.delete(id);
    activeIds.delete(id);
    release();
    if (artPath) { try { await removeTemp(artPath); } catch {} }
  }
}

export async function cancelJobs(ids) {
  for (const id of ids || []) {
    try { await cancelJob(id); } catch {}
  }
}

export async function cancelAll() {
  const ids = [...activeIds];
  for (const id of ids) {
    try { await cancelJob(id); } catch {}
  }
  return ids.length;
}
