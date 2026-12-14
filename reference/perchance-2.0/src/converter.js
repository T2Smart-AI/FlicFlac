// FlicFlac Web — conversion engine (FFmpeg wasm, single-threaded for max compat).
// Faithful to the original CLI mapping (lame/flac/oggenc/MAC/faad) but unified:
// one direct FFmpeg pass replaces the old two-step hybrid temp-WAV flow.

let classWorkerURL = null;
let logFn = (...a) => console.log(...a);

export function setLogger(fn) { logFn = fn; }

function log(...a) { try { logFn(...a); } catch {} }

// new Worker(crossOriginURL) throws (web-platform same-origin rule, not a
// perchance limit) — so we blob-wrap the tiny @ffmpeg class-worker with its
// relative imports rewritten to absolute URLs. Same documented shim as AGENTS.md.
async function getClassWorkerURL() {
  if (classWorkerURL) return classWorkerURL;
  const base = '../vendor/esm.sh/@ffmpeg/ffmpeg@0.12.15.js/es2022';
  let src = await (await fetch(base + '/worker.mjs')).text();
  src = src.split('./dist/esm/').join(base + '/dist/esm/');
  classWorkerURL = URL.createObjectURL(new Blob([src], { type: 'text/javascript' }));
  return classWorkerURL;
}

let maxInstances = 2;
const pool = []; // {inst, fetchFile, busy, ready}
export function setMaxInstances(n) {
  maxInstances = Math.max(1, Math.min(3, n | 0 || 1));
  log('$ pool size = ' + maxInstances);
}
export function poolStatus() {
  return { total: pool.length, busy: pool.filter((s) => s.busy).length, max: maxInstances };
}

async function makeInstance(onStatus) {
  const st = onStatus || (() => {});
  st('loading ffmpeg engine (' + (pool.length + 1) + '/' + maxInstances + ')…');
  log('$ ffmpeg: loading single-thread core (no COOP/COEP needed)');
  const { FFmpeg } = await import('../vendor/esm.sh/@ffmpeg/ffmpeg@0.12.15.js');
  const { fetchFile, toBlobURL } = await import('../vendor/esm.sh/@ffmpeg/util@0.12.2.js');
  const inst = new FFmpeg();
  inst.on('log', ({ message }) => log('ffmpeg: ' + message));
  // @ffmpeg/core (NOT core-st/core-mt) is the 0.12.x single-thread build.
  const base = 'https://cdn.jsdelivr.net/npm/@ffmpeg/core@0.12.9/dist/esm';
  const coreURL = await toBlobURL(base + '/ffmpeg-core.js', 'text/javascript');
  const wasmURL = await toBlobURL(base + '/ffmpeg-core.wasm', 'application/wasm');
  await inst.load({ classWorkerURL: await getClassWorkerURL(), coreURL, wasmURL });
  log('$ ffmpeg: worker ready');
  return { inst, fetchFile };
}

async function acquire(onStatus) {
  for (;;) {
    const free = pool.find((s) => !s.busy && s.ready);
    if (free) { free.busy = true; return free; }
    if (pool.length < maxInstances) {
      const slot = { inst: null, fetchFile: null, busy: true, ready: false };
      pool.push(slot);
      try {
        const made = await makeInstance(onStatus);
        slot.inst = made.inst; slot.fetchFile = made.fetchFile; slot.ready = true;
        return slot;
      } catch (e) {
        pool.splice(pool.indexOf(slot), 1);
        throw e;
      }
    }
    await new Promise((r) => setTimeout(r, 120));
  }
}
function release(slot) { slot.busy = false; }

export async function ensureFFmpeg(onStatus) {
  const s = await acquire(onStatus);
  release(s);
  return s.inst;
}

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
export const ART_FORMATS = new Set(['MP3', 'FLAC', 'OGG', 'OPUS', 'M4A']);
export function buildArgs(o) {
  // o: { inName, outName, format, mp3Mode, mp3Kbps, vbrLevel,
  //      oggQuality, flacLevel, aacBitrate, opusBitrate, sampleRate, channels, volume,
  //      artist, title, year, album, bpm, key, normalize, stripVideo, preserveTags,
  //      artName, tempoRatio, trimStart, trimEnd }
  const F = (o.format || 'MP3').toUpperCase();
  const a = ['-hide_banner', '-y', '-i', o.inName];
  if (o.artName && ART_FORMATS.has(F)) a.push('-i', o.artName);
  if (o.stripVideo) a.push('-vn');
  if (o.artName && ART_FORMATS.has(F)) {
    a.push('-map', '0:a', '-map', '1', '-c:v', 'copy', '-disposition:v', 'attached_pic');
  }
  if (o.preserveTags) a.push('-map_metadata', '0');
  if (o.sampleRate && +o.sampleRate > 0) { a.push('-ar', String(o.sampleRate)); }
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
  if (filters.length) { a.push('-filter:a', filters.join(',')); }
  if (o.trimStart != null && +o.trimStart > 0) a.push('-ss', String(+o.trimStart));
  if (o.trimEnd != null && +o.trimEnd > 0 && +o.trimEnd > (+o.trimStart || 0)) a.push('-to', String(+o.trimEnd));

  const meta = [];
  if (o.title) meta.push('-metadata', 'title=' + o.title);
  if (o.artist) meta.push('-metadata', 'artist=' + o.artist);
  if (o.album) meta.push('-metadata', 'album=' + o.album);
  if (o.year) meta.push('-metadata', 'date=' + o.year);
  if (o.bpm) meta.push('-metadata', 'BPM=' + o.bpm);
  if (o.key) meta.push('-metadata', 'initialkey=' + o.key);

  if (F === 'WAV') {
    a.push('-c:a', 'pcm_s16le', ...meta, o.outName);
  } else if (F === 'FLAC') {
    const lvl = Math.max(0, Math.min(8, +o.flacLevel ?? 5));
    a.push('-c:a', 'flac', '-compression_level', String(lvl), ...meta, o.outName);
  } else if (F === 'MP3') {
    if ((o.mp3Mode || 'CBR').toUpperCase() === 'VBR') {
      const q = Math.max(0, Math.min(9, +o.vbrLevel ?? 4));
      a.push('-c:a', 'libmp3lame', '-q:a', String(q), ...meta, '-id3v2_version', '3', o.outName);
    } else {
      a.push('-c:a', 'libmp3lame', '-b:a', (o.mp3Kbps || 192) + 'k', ...meta, '-id3v2_version', '3', o.outName);
    }
  } else if (F === 'OGG') {
    const q = Math.max(0, Math.min(10, +o.oggQuality ?? 5));
    // ffmpeg libvorbis -q:a scale is 0..10 mapped via -qscale? use -q:a N
    a.push('-c:a', 'libvorbis', '-q:a', String(q), ...meta, o.outName);
  } else if (F === 'OPUS') {
    a.push('-c:a', 'libopus', '-b:a', (o.opusBitrate || 128) + 'k', ...meta, o.outName);
  } else if (F === 'M4A') {
    a.push('-c:a', 'aac', '-b:a', (o.aacBitrate || 192) + 'k', ...meta, '-movflags', '+faststart', o.outName);
  } else if (F === 'APE') {
    // ffmpeg native Monkey's Audio encoder (may be unavailable in some builds)
    a.push('-c:a', 'ape', ...meta, o.outName);
  } else {
    a.push('-c:a', 'copy', ...meta, o.outName);
  }
  return a;
}

export function cmdPreview(args) {
  return 'ffmpeg ' + args.map(s => (/\s/.test(s) ? '"' + s.replace(/"/g, '\\"') + '"' : s)).join(' ');
}

// duration helper: audio tag first, video tag fallback (fast, no full decode)
export function probeDuration(file) {
  const probe = (tag) => new Promise((resolve) => {
    try {
      const url = URL.createObjectURL(file);
      const el = document.createElement(tag);
      el.preload = 'metadata';
      el.muted = true;
      const done = (d) => { try { URL.revokeObjectURL(url); } catch {} resolve(d || 0); };
      el.onloadedmetadata = () => done(el.duration && isFinite(el.duration) ? el.duration : 0);
      el.onerror = () => done(0);
      el.src = url;
      setTimeout(() => done(0), 7000);
    } catch { resolve(0); }
  });
  return probe('audio').then((d) => (d > 0 ? d : probe('video')));
}

function safeName(s) {
  return String(s).replace(/[^\w.\-()\[\] ]+/g, '_').slice(0, 120);
}

export async function convertOne(file, opts, onProg) {
  const slot = await acquire(opts.onStatus);
  const inst = slot.inst, fetchFile = slot.fetchFile;
  const inExt = extOf(file.name) || 'bin';
  const base = file.name.replace(/\.[^.]+$/, '') || 'audio';
  const fmtUp = (opts.format || 'mp3').toUpperCase();
  const outExt = fmtUp === 'M4A' ? 'm4a' : (opts.format || 'mp3').toLowerCase();
  const inName = 'in_' + Math.random().toString(36).slice(2) + '.' + inExt;
  const outName = 'out_' + Math.random().toString(36).slice(2) + '.' + outExt;
  const artName = (opts.artBytes && ART_FORMATS.has(fmtUp))
    ? 'art_' + Math.random().toString(36).slice(2) + '.' + (opts.artMime === 'image/png' ? 'png' : 'jpg')
    : '';

  const title = opts.titleAuto === false ? (opts.title || '') : base;
  const baseOpts = {
    ...opts, inName, outName,
    title: (opts.title ?? title) || base,
    stripVideo: opts.stripVideo ?? isVideoInput(file.name),
  };
  const args = buildArgs({ ...baseOpts, artName: artName || undefined });
  log('$ ' + cmdPreview(args) + '   # ' + file.name);

  const progHandler = ({ progress, time }) => {
    // progress is 0..1 when duration known; time is microseconds
    let p = 0;
    if (typeof progress === 'number' && isFinite(progress) && progress > 0) p = Math.min(1, progress);
    else if (opts.duration && time) p = Math.min(1, (time / 1e6) / opts.duration);
    try { onProg && onProg(Math.max(0, Math.min(1, p))); } catch {}
  };
  inst.on('progress', progHandler);
  const runOnce = async (useArt) => {
    try { await inst.deleteFile(inName); } catch {}
    try { await inst.deleteFile(outName); } catch {}
    if (artName) { try { await inst.deleteFile(artName); } catch {} }
    await inst.writeFile(inName, await fetchFile(file));
    if (useArt && artName) await inst.writeFile(artName, opts.artBytes);
    try { onProg && onProg(0.02); } catch {}
    const t0 = performance.now();
    await inst.exec(useArt ? args : buildArgs(baseOpts));
    const dt = performance.now() - t0;
    let data = null;
    try { data = await inst.readFile(outName); } catch (e) {
      throw new Error('encoder produced no output (unsupported combo?)');
    }
    return { data, dt };
  };
  try {
    let data, dt;
    try {
      ({ data, dt } = await runOnce(!!artName));
    } catch (e) {
      if (!artName) throw e; // no art involved: real failure
      log('$ artwork attach failed, retrying without art: ' + String(e && e.message || e));
      ({ data, dt } = await runOnce(false));
    }
    try { onProg && onProg(1); } catch {}
    const blob = new Blob([data.buffer ? data : data], { type: mimeForExt(outExt) });
    return {
      blob,
      outFileName: safeName(base) + '.' + outExt,
      ms: dt,
      cmd: cmdPreview(args),
    };
  } finally {
    try { inst.off('progress', progHandler); } catch {}
    try { await inst.deleteFile(inName); } catch {}
    try { await inst.deleteFile(outName); } catch {}
    if (artName) { try { await inst.deleteFile(artName); } catch {} }
    release(slot);
  }
}
