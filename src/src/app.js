// FliC-FlaC 2.0 — UI + queue + settings + dialogs + themes. No framework, vanilla + FFmpeg.
import { ensureFFmpeg, convertOne, probeDuration, extOf, mimeForExt, setMaxInstances, isVideoInput, engineState, cancelAll } from './converter.js';
import { THEMES, themeById, applyTheme, currentFmt } from './themes.js';
import { mbSearch, coverArtBytes, fetchLyrics, lrcFileName } from './tags.js';
import { decodeFile, detectBPM, detectKey, findSilences, sliceBuffer, encodeWavBlob, parseCue, parseFilename } from './dj.js';
import {
  PathFile, pickFiles, pickFolderFiles, scanPaths, pickOutputFolder,
  saveCopy, saveBytes, readBytes, writeTemp, openFolder, installDropHandler, toFileUrl,
} from './bridge.js';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];

const LS_KEY = 'flicflac-web-v1';
const state = {
  format: 'MP3',
  queue: [], // {id,file,path,name,size,ext,duration,status,progress,outPath,outName,outSize,error,ms,hue}
  converting: false,
  stopFlag: false,
  confirmOverwrite: '', // '', 'YesAll', 'NoAll'
  confirmDeleteAll: '',
  engineReady: false,
  settings: {
    mp3Preset: 'CD Quality 192',
    mp3Mode: 'CBR', mp3Kbps: 192, vbrLevel: 4,
    oggQuality: 5, flacLevel: 5, apeLevel: 2000, opusBitrate: 128, aacBitrate: 192,
    sampleRate: '0', channels: '0', volume: 100, normalize: false,
    artist: '', yearAuto: true, year: String(new Date().getFullYear()),
    deleteInput: false, autoDownload: true, abortOnError: true, suppressErrors: false,
    confirmBefore: 'FLAC,WAV,MP3,OGG,APE,M4A,AAC',
    theme: 'midnight',
    concurrency: 2, preserveTags: true, preserveArt: true,
    outputMode: 'origin', outputDir: '', overwrite: false,
  },
  engine: null,
};

const FORMATS = [
  { f: 'FLAC', d: 'lossless · best archive' },
  { f: 'WAV', d: 'uncompressed · editors' },
  { f: 'MP3', d: 'universal · presets below' },
  { f: 'OGG', d: 'vorbis · quality 0-10' },
  { f: 'APE', d: "monkey's · import only", apeNote: true },
  { f: 'M4A', d: 'NEW · aac for apple', isNew: true },
  { f: 'OPUS', d: 'NEW · voice + small', isNew: true },
];

const MP3_PRESETS = [
  { label: 'Custom', mode: null },
  { label: 'Low Quality 96', mode: 'CBR', kbps: 96 },
  { label: 'Normal 128', mode: 'CBR', kbps: 128 },
  { label: 'CD Quality 192', mode: 'CBR', kbps: 192 },
  { label: 'Studio Quality 320', mode: 'CBR', kbps: 320 },
  { label: 'VBR Normal', mode: 'VBR', vbr: 4 },
  { label: 'VBR High Quality', mode: 'VBR', vbr: 2 },
  { label: 'VBR Extreme', mode: 'VBR', vbr: 0 },
];

function save() {
  try { localStorage.setItem(LS_KEY, JSON.stringify({ format: state.format, settings: state.settings })); } catch {}
}
function load() {
  try {
    const o = JSON.parse(localStorage.getItem(LS_KEY) || 'null');
    if (o && o.settings) {
      const legacy = !('outputMode' in o.settings);
      Object.assign(state.settings, o.settings);
      // older builds saved a fixed Downloads folder; new default = next to source
      if (legacy) { state.settings.outputMode = 'origin'; state.settings.outputDir = ''; }
    }
    if (o && o.format) state.format = o.format;
  } catch {}
}

function elog(...a) {
  const el = $('#logEl');
  if (!el) return;
  const line = a.map(x => typeof x === 'string' ? x : JSON.stringify(x)).join(' ');
  el.textContent += (el.textContent ? '\n' : '') + line;
  el.parentElement.open = true;
  el.scrollTop = el.scrollHeight;
}
function fmtSize(b) {
  if (b == null) return '—';
  if (b < 1024) return b + ' B';
  if (b < 1048576) return (b / 1024).toFixed(1) + ' KB';
  if (b < 1073741824) return (b / 1048576).toFixed(1) + ' MB';
  return (b / 1073741824).toFixed(2) + ' GB';
}
function fmtTime(s) {
  if (!s || !isFinite(s)) return '—';
  s = Math.round(s);
  return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
}

// ---------- custom dialogs (faithful Yes/No/Yes to All/No to All) ----------
function dlg(html) {
  const ov = document.createElement('div');
  ov.className = 'overlay';
  ov.innerHTML = '<div class="dlg">' + html + '</div>';
  document.body.appendChild(ov);
  return ov;
}
// dialogs are serialised: parallel workers must never stack prompts
let dlgLock = Promise.resolve();
function serialized(fn) {
  const p = dlgLock.then(fn, fn);
  dlgLock = p.catch(() => {});
  return p;
}
function confirm4(title, text) {
  return serialized(() => new Promise((resolve) => {
    const ov = dlg('<h3>' + title + '</h3><p>' + text + '</p><div class="dbtns">'
      + '<button class="btn ghost" data-v="No">No</button>'
      + '<button class="btn ghost" data-v="NoAll">No to All</button>'
      + '<button class="btn ghost" data-v="YesAll">Yes to All</button>'
      + '<button class="btn primary" data-v="Yes">Yes</button></div>');
    ov.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      ov.remove();
      resolve(b.dataset.v);
    });
  }));
}
function alertBox(title, text) {
  return serialized(() => new Promise((resolve) => {
    const ov = dlg('<h3>' + title + '</h3><p>' + text + '</p><div class="dbtns"><button class="btn primary">Close</button></div>');
    ov.querySelector('button').onclick = () => { ov.remove(); resolve(); };
  }));
}
function needConfirm(ext) {
  const list = (state.settings.confirmBefore || '').toUpperCase();
  return list.split(',').map(s => s.trim()).includes(String(ext || '').toUpperCase());
}
async function okToOverwrite(outName) {
  if (!needConfirm(extOf(outName))) return true;
  if (state.confirmOverwrite === 'YesAll') return true;
  if (state.confirmOverwrite === 'NoAll') return false;
  const a = await confirm4('Confirm Overwrite', 'Overwrite output ' + extOf(outName).toUpperCase() + '?<br><b>' + outName + '</b>');
  if (a === 'Yes') return true;
  if (a === 'YesAll') { state.confirmOverwrite = 'YesAll'; return true; }
  if (a === 'NoAll') { state.confirmOverwrite = 'NoAll'; return false; }
  return false;
}

// ---------- queue UI ----------
let hueSeed = Math.floor(Math.random() * 360);
function nextHue() { hueSeed = (hueSeed + 137) % 360; return hueSeed; }

function renderQueue() {
  const ul = $('#queueEl');
  const empty = $('#emptyEl');
  ul.innerHTML = '';
  if (!state.queue.length) { empty.hidden = false; }
  else empty.hidden = true;
  for (const q of state.queue) {
    const li = document.createElement('li');
    li.className = 'qitem';
    li.dataset.id = q.id;
    const fc = currentFmt(state.format);
    const stTxt = q.status === 'done' ? 'done' : q.status === 'error' ? 'error' : q.status === 'working' ? 'converting…' : q.status === 'queued' ? 'queued' : 'ready';
    const stCls = q.status === 'done' ? 'done' : q.status === 'error' ? 'err' : q.status === 'working' ? 'work' : 'wait';
    li.innerHTML =
      '<div class="fico" style="background:color-mix(in srgb, ' + fc.c1 + ' 34%, var(--field));border-color:color-mix(in srgb, ' + fc.c2 + ' 45%, var(--line))">' + (q.ext || '?').toUpperCase().slice(0, 4) + '</div>'
      + '<div class="qmeta"><div class="qname" title="' + q.name.replace(/"/g, '&quot;') + '">' + q.name + '</div>'
      + '<div class="qsub"><span class="badge in">' + (q.ext || '?').toUpperCase() + (isVideoInput(q.name) ? ' 🎬' : '') + ' → ' + state.format + '</span>'
      + '<span>' + fmtSize(q.size) + (q.outPath ? ' → ' + fmtSize(q.outSize) : '') + '</span>'
      + (q.duration ? '<span>' + fmtTime(q.duration) + '</span>' : '')
      + (q.tags ? '<span class="badge out" style="background:linear-gradient(90deg,var(--ok),var(--acc))">tagged</span>' : '')
      + (q.analysis && q.analysis.bpm ? '<span>' + q.analysis.bpm + ' BPM' + (q.analysis.key ? ' · ' + q.analysis.key : '') + '</span>' : '')
      + (q.tempo && q.tempo.apply ? '<span>⏩ ' + q.tempo.to + ' BPM</span>' : '')
      + (q.trim ? '<span>✂ ' + q.trim.start + '–' + q.trim.end + 's</span>' : '')
      + '<span class="st ' + stCls + '">' + stTxt + (q.progress > 0 && q.progress < 1 && q.status === 'working' ? ' ' + Math.round(q.progress * 100) + '%' : '') + '</span>'
      + (q.error ? '<span class="st err">' + q.error + '</span>' : '')
      + '</div>'
      + '<div class="pbar' + (q.status === 'done' ? ' done' : '') + '"><i style="--c1:hsl(' + q.hue + ' 52% 58%);--c2:hsl(' + ((q.hue + 60) % 360) + ' 48% 54%);width:' + Math.round((q.progress || 0) * 100) + '%"></i></div></div>'
      + '<div class="qact"></div>';
    const act = li.querySelector('.qact');
    const tagB = document.createElement('button'); tagB.className = 'mini'; tagB.textContent = 'tag'; tagB.title = 'auto-tag: MusicBrainz + cover art + lyrics (keyless)';
    tagB.onclick = () => tagDialog(q.id);
    act.appendChild(tagB);
    const djB = document.createElement('button'); djB.className = 'mini'; djB.textContent = 'DJ'; djB.title = 'DJ tools: BPM/key detect, tempo match, trim, silence + CUE split';
    djB.onclick = () => djDialog(q.id);
    act.appendChild(djB);
    if (q.outPath) {
      const b = document.createElement('button'); b.className = 'mini'; b.textContent = '↓ save';
      b.onclick = () => downloadOne(q.id);
      act.appendChild(b);
      const p = document.createElement('button'); b.className = 'mini'; p.className = 'mini'; p.textContent = '▶ play';
      p.onclick = () => previewItem(q.id);
      act.appendChild(p);
    } else {
      const p = document.createElement('button'); p.className = 'mini'; p.textContent = '▶';
      p.title = 'preview source';
      p.onclick = () => previewItem(q.id);
      act.appendChild(p);
    }
    const x = document.createElement('button'); x.className = 'mini'; x.textContent = '✕';
    x.onclick = () => { state.queue = state.queue.filter(v => v.id !== q.id); renderQueue(); updateGlobal(true); };
    act.appendChild(x);
    ul.appendChild(li);
  }
  const n = state.queue.length;
  const done = state.queue.filter(q => q.status === 'done').length;
  $('#countEl').textContent = n ? (done + ' / ' + n + ' done') : 'queue empty';
  $('#convertBtn').disabled = !n || state.converting;
}

function updateItem(id) {
  const q = state.queue.find(v => v.id === id);
  if (!q) return;
  const li = $('#queueEl').querySelector('[data-id="' + id + '"]');
  if (!li) { renderQueue(); return; }
  const bar = li.querySelector('.pbar > i');
  if (bar) bar.style.width = Math.round((q.progress || 0) * 100) + '%';
  const st = li.querySelector('.st');
  if (st) {
    st.textContent = q.status === 'working' ? ('converting… ' + Math.round((q.progress || 0) * 100) + '%') : q.status;
    st.className = 'st ' + (q.status === 'done' ? 'done' : q.status === 'error' ? 'err' : q.status === 'working' ? 'work' : 'wait');
  }
  updateGlobal();
}

function updateGlobal(reset) {
  const n = state.queue.length;
  if (!n) {
    $('#gBar').style.width = '0%';
    $('#gTxt').textContent = 'idle — add audio files to begin';
    $('#gStats').innerHTML = 'global progress <b>0%</b> · per-file bars above are individually coloured and animated';
    return;
  }
  let sum = 0;
  for (const q of state.queue) sum += (q.status === 'done' ? 1 : (q.progress || 0));
  const p = sum / n;
  if (!reset) {
    $('#gBar').style.width = (p * 100).toFixed(1) + '%';
    const done = state.queue.filter(q => q.status === 'done').length;
    $('#gTxt').textContent = state.converting ? ('converting… ' + Math.round(p * 100) + '%') : (done === n && n ? 'all done ✓' : Math.round(p * 100) + '%');
    const cur = state.queue.find(q => q.status === 'working');
    $('#gStats').innerHTML = 'global progress <b>' + Math.round(p * 100) + '%</b> · <b>' + done + '</b> of <b>' + n + '</b> files'
      + (cur ? ' · now: <b>' + cur.name + '</b>' : '');
  } else {
    renderQueue();
  }
}

// ---------- adding files (native paths, incl. folders, drop onto format cards) ----------
async function addEntries(entries) {
  const arr = (entries || []).filter((f) => f && f.path);
  if (!arr.length) return;
  for (const f of arr) {
    if (f.name.startsWith('.')) continue;
    const q = {
      id: 'q' + Math.random().toString(36).slice(2, 9),
      file: f, path: f.path, name: f.name, size: f.size,
      ext: extOf(f.name) || 'audio',
      duration: 0, status: 'ready', progress: 0,
      outPath: '', outName: '', outSize: 0, error: '', ms: 0,
      hue: nextHue(),
      tags: null, analysis: null, tempo: null, trim: null, _buf: null,
    };
    state.queue.push(q);
    probeDuration(f.path).then((d) => { q.duration = d; renderQueue(); });
  }
  elog('$ queue: +' + arr.length + ' file(s)');
  renderQueue(); updateGlobal();
}

async function addPaths(paths) {
  if (!paths || !paths.length) return;
  try {
    await addEntries(await scanPaths(paths));
  } catch (e) {
    elog('ERR add: ' + String(e && e.message || e));
  }
}

async function addViaDialog() {
  try { await addEntries(await pickFiles()); } catch (e) { elog('ERR pick: ' + String(e && e.message || e)); }
}
async function addFolderViaDialog() {
  try { await addEntries(await pickFolderFiles()); } catch (e) { elog('ERR folder: ' + String(e && e.message || e)); }
}

// ---------- conversion loop (parallel workers, TAC-style) ----------
async function convertItem(q, stats) {
  if (state.stopFlag) return;
  if (q.status === 'done' && q.outPath) return;
  const outGuess = q.name.replace(/\.[^.]+$/, '') + '.' + state.format.toLowerCase();
  const clash = state.queue.some(o => o !== q && o.outName === outGuess && o.status === 'done');
  if (clash) {
    const okw = await okToOverwrite(outGuess);
    if (!okw) { q.status = 'ready'; q.progress = 0; stats.skip++; renderQueue(); updateGlobal(); return; }
  }
  q.status = 'working'; q.error = ''; q.progress = 0.01;
  updateItem(q.id);
  const s = state.settings;
  const t = q.tags || {};
  try {
    const r = await convertOne(q.file, {
      format: state.format,
      outputDir: s.outputMode === 'custom' ? (s.outputDir || '') : '',
      overwrite: !!s.overwrite,
      mp3Mode: s.mp3Mode, mp3Kbps: s.mp3Kbps, vbrLevel: s.vbrLevel,
      oggQuality: s.oggQuality, flacLevel: s.flacLevel, apeLevel: s.apeLevel,
      opusBitrate: s.opusBitrate, aacBitrate: s.aacBitrate,
      sampleRate: s.sampleRate, channels: s.channels, volume: s.volume, normalize: s.normalize,
      title: t.title || undefined,
      artist: t.artist || s.artist || undefined,
      album: t.album || undefined,
      year: t.year || (s.yearAuto ? String(new Date().getFullYear()) : s.year) || undefined,
      bpm: q.analysis && q.analysis.bpm ? String(q.analysis.bpm) : undefined,
      key: q.analysis && q.analysis.key ? q.analysis.key : undefined,
      preserveTags: s.preserveTags,
      keepArt: !!s.preserveArt,
      artBytes: (s.preserveArt && t.artBytes) ? t.artBytes : null,
      artMime: t.artMime || 'image/jpeg',
      tempoRatio: (q.tempo && q.tempo.apply && q.tempo.ratio) ? q.tempo.ratio : 0,
      trimStart: q.trim ? q.trim.start : 0,
      trimEnd: q.trim ? q.trim.end : 0,
      duration: q.duration,
      onStatus: (x) => { $('#gTxt').textContent = x; },
    }, (p) => { q.progress = p; updateItem(q.id); });
    q.outPath = r.outPath; q.outName = r.outFileName; q.outSize = r.size; q.ms = r.ms;
    q.status = 'done'; q.progress = 1;
    stats.ok++;
    elog('ok: ' + q.name + ' → ' + r.outFileName + ' (' + fmtSize(r.size) + ', ' + Math.round(r.ms) + 'ms)');
    if (s.deleteInput) {
      let del = true;
      if (needConfirm(q.ext)) {
        if (state.confirmDeleteAll === 'NoAll') del = false;
        else if (state.confirmDeleteAll !== 'YesAll') {
          const a = await confirm4('Confirm Delete', 'Delete input ' + q.ext.toUpperCase() + '?<br><b>' + q.name + '</b><br>(removes it from the queue)');
          if (a === 'YesAll') state.confirmDeleteAll = 'YesAll';
          else if (a === 'NoAll') { state.confirmDeleteAll = 'NoAll'; del = false; }
          else del = (a === 'Yes');
        }
      }
      if (del) elog('del: source removed from queue: ' + q.name);
    }
    if (s.autoDownload) downloadOne(q.id, true);
  } catch (e) {
    if (state.stopFlag && q.status === 'working') { q.status = 'ready'; q.progress = 0; }
    else {
      let msg = String(e && e.message || e);
      if (isVideoInput(q.name) && /no output|stream/i.test(msg)) msg += ' — does that video contain an audio track?';
      q.status = 'error'; q.error = msg.slice(0, 160);
      stats.fail++;
      elog('ERR ' + q.name + ': ' + q.error);
      if (!s.suppressErrors && s.abortOnError) {
        state.stopFlag = true;
        await alertBox('Conversion failed', q.name + '<br><br>' + q.error);
      }
    }
  }
  renderQueue(); updateGlobal();
}

async function convertAll() {
  if (state.converting || !state.queue.length) return;
  if (state.format === 'APE') {
    await alertBox('APE output is not available',
      'The bundled FFmpeg engine can <b>read</b> .ape files (convert them to FLAC, WAV, MP3…), but it cannot <b>write</b> Monkey\u2019s Audio — no FFmpeg build ships that encoder.<br><br>Use the classic FlicFlac 1.11 (MAC.exe) for .ape output. For a lossless target, pick FLAC instead.');
    return;
  }
  state.converting = true; state.stopFlag = false;
  state.confirmOverwrite = '';
  setMaxInstances(state.settings.concurrency || 1);
  renderQueue();
  $('#stopBtn').disabled = false;
  elog('$ convert: target=' + state.format + ' files=' + state.queue.length + ' workers=' + (state.settings.concurrency || 1));
  try {
    await ensureFFmpeg((s) => { $('#gTxt').textContent = s; });
    state.engineReady = true;
  } catch (e) {
          await alertBox('ffmpeg engine not found', 'Put <b>ffmpeg.exe</b> next to Flic-Flac 2.0.exe (portable), or install ffmpeg on PATH, then try again.<br><br>' + String(e && e.message || e));
    state.converting = false; $('#stopBtn').disabled = true; renderQueue();
    return;
  }
  const t0 = performance.now();
  const stats = { ok: 0, fail: 0, skip: 0 };
  const items = state.queue.filter((q) => !(q.status === 'done' && q.outPath));
  let idx = 0;
  async function worker() {
    for (;;) {
      if (state.stopFlag) return;
      const i = idx++;
      if (i >= items.length) return;
      await convertItem(items[i], stats);
    }
  }
  const n = Math.max(1, Math.min(state.settings.concurrency || 1, items.length));
  await Promise.all(Array.from({ length: n }, worker));
  state.converting = false;
  $('#stopBtn').disabled = true;
  renderQueue(); updateGlobal();
  const dt = ((performance.now() - t0) / 1000).toFixed(1);
  elog('$ done: ok=' + stats.ok + ' fail=' + stats.fail + ' skipped=' + stats.skip + ' in ' + dt + 's');
  if (!state.settings.suppressErrors && stats.skip) await alertBox('Skipped files', stats.skip + ' file(s) skipped at your request.');
}

async function downloadOne(id, silent) {
  const q = state.queue.find(v => v.id === id);
  if (!q || !q.outPath) return;
  if (silent) { elog('save: ' + q.outName + ' → ' + q.outPath); return; }
  try {
    const target = await saveCopy(q.outPath, q.outName);
    if (target) elog('save: ' + q.outName + ' → ' + target);
  } catch (e) { elog('ERR save: ' + String(e && e.message || e)); }
}

async function downloadZip() {
  const done = state.queue.filter(q => q.outPath);
  if (!done.length) { await alertBox('Nothing to zip', 'Convert something first.'); return; }
  $('#gTxt').textContent = 'building zip…';
  const { default: JSZip } = await import('../vendor/esm.sh/jszip@3.10.1.js');
  const zip = new JSZip();
  for (const q of done) {
    try { zip.file(q.outName, await readBytes(q.outPath)); }
    catch (e) { elog('ERR zip add ' + q.outName + ': ' + String(e && e.message || e)); }
  }
  const bytes = await zip.generateAsync({ type: 'uint8array' }, (m) => {
    $('#gBar').style.width = Math.round(m.percent) + '%';
    $('#gTxt').textContent = 'zipping… ' + Math.round(m.percent) + '%';
  });
  try {
    const target = await saveBytes('flic-flac-' + state.format.toLowerCase() + '-' + Date.now() + '.zip', bytes);
    if (target) elog('save: zip with ' + done.length + ' file(s) → ' + target);
  } catch (e) { elog('ERR zip save: ' + String(e && e.message || e)); }
  updateGlobal();
}

// ---------- auto-tag: MusicBrainz + Cover Art Archive + LRCLIB (all keyless) ----------
async function tagDialog(id) {
  const q = state.queue.find((v) => v.id === id);
  if (!q) return;
  const guess = parseFilename(q.name);
  const ov = dlg('<h3>Auto-tag (no signup needed)</h3>'
    + '<p>' + q.name + ' · matches come from the open MusicBrainz database</p>'
    + '<div class="field" style="margin-bottom:8px"><label>Artist guess</label><input type="text" id="tgArtist" value="' + (q.tags && q.tags.artist ? q.tags.artist : guess.artist).replace(/"/g, '&quot;') + '"></div>'
    + '<div class="field" style="margin-bottom:8px"><label>Title guess</label><input type="text" id="tgTitle" value="' + (q.tags && q.tags.title ? q.tags.title : guess.title).replace(/"/g, '&quot;') + '"></div>'
    + '<div class="rowbtns"><button class="btn primary" id="tgGo">search</button><button class="btn ghost" id="tgLrc">fetch lyrics (.lrc)</button></div>'
    + '<div id="tgRes" style="margin-top:8px;max-height:220px;overflow:auto"></div>'
    + '<div id="tgArt" style="margin-top:8px"></div>'
    + '<div class="dbtns"><button class="btn ghost" id="tgManual">save manual edits</button><button class="btn primary" id="tgClose">close</button></div>');
  const res = ov.querySelector('#tgRes');
  const artBox = ov.querySelector('#tgArt');
  ov.querySelector('#tgClose').onclick = () => ov.remove();
  ov.querySelector('#tgManual').onclick = () => {
    q.tags = {
      artist: ov.querySelector('#tgArtist').value.trim(),
      title: ov.querySelector('#tgTitle').value.trim(),
      album: (q.tags && q.tags.album) || '', year: (q.tags && q.tags.year) || '',
      artBytes: (q.tags && q.tags.artBytes) || null, artMime: (q.tags && q.tags.artMime) || 'image/jpeg',
    };
    save(); renderQueue();
    elog('tag: manual tags saved for ' + q.name);
    artBox.innerHTML = '<span class="pill">manual tags saved — they will be written on convert</span>';
  };
  const doSearch = async () => {
    const ar = ov.querySelector('#tgArtist').value.trim();
    const ti = ov.querySelector('#tgTitle').value.trim();
    res.innerHTML = '<span class="pill">searching MusicBrainz…</span>';
    try {
      const list = await mbSearch(ti, ar);
      if (!list.length) { res.innerHTML = '<span class="pill">no matches — try fewer words</span>'; return; }
      res.innerHTML = '';
      for (const r of list) {
        const b = document.createElement('button');
        b.className = 'trow';
        b.innerHTML = '<span><b>' + r.title + '</b><small>' + r.artist + (r.release ? ' · ' + r.release : '') + (r.date ? ' · ' + r.date : '') + '</small></span>';
        b.onclick = async () => {
          b.disabled = true;
          artBox.innerHTML = '<span class="pill">fetching cover art…</span>';
          let art = null, artMime = 'image/jpeg';
          try {
            const a = await coverArtBytes(r.releaseId);
            art = a.bytes; artMime = a.mime;
          } catch (e) { elog('tag: no cover art for ' + r.title); }
          q.tags = { artist: r.artist, title: r.title, album: r.release, year: r.date, artBytes: art, artMime };
          save(); renderQueue();
          elog('tag: ' + q.name + ' → ' + r.artist + ' - ' + r.title + (art ? ' +art' : ' (no art)'));
          artBox.innerHTML = (art ? '<img src="' + URL.createObjectURL(new Blob([art], { type: artMime })) + '" style="max-width:120px;border-radius:8px;border:1px solid var(--line)">' : '<span class="pill">no cover found</span>')
            + '<div class="hint">tags + art saved — written into the file on convert</div>';
          [...res.querySelectorAll('button')].forEach((x) => x.classList.remove('sel'));
          b.classList.add('sel');
        };
        res.appendChild(b);
      }
    } catch (e) {
      const m = String(e && e.message || e);
      res.innerHTML = '<span class="pill">lookup failed: ' + m.slice(0, 100)
        + (/503|429/.test(m) ? ' — MusicBrainz rate-limits to ~1 req/sec, wait a few seconds and retry' : ' (offline?)') + '</span>';
    }
  };
  ov.querySelector('#tgGo').onclick = doSearch;
  ov.querySelector('#tgLrc').onclick = async () => {
    const ar = ov.querySelector('#tgArtist').value.trim();
    const ti = ov.querySelector('#tgTitle').value.trim();
    artBox.innerHTML = '<span class="pill">fetching lyrics…</span>';
    try {
      const l = await fetchLyrics(ar, ti, '', q.duration);
      const txt = l.synced || l.plain;
      if (!txt) throw new Error('empty');
      await saveBytes(lrcFileName(q.name), new TextEncoder().encode(txt));
      artBox.innerHTML = '<span class="pill">lyrics saved (' + (l.synced ? 'synced' : 'plain') + ')</span>';
      elog('tag: lyrics downloaded for ' + q.name);
    } catch (e) { artBox.innerHTML = '<span class="pill">no lyrics: ' + String(e && e.message || e).slice(0, 100) + '</span>'; }
  };
  doSearch();
}

// ---------- DJ tools: BPM/key, tempo match, trim, silence + CUE split ----------
async function getBuffer(q) {
  if (!q._buf) {
    elog('dj: decoding ' + q.name + ' for analysis…');
    q._buf = await decodeFile(q.file);
  }
  return q._buf;
}
async function pushSegment(bytes, name, tags) {
  const path = await writeTemp(name, bytes);
  const entry = new PathFile({ path, name, size: bytes.length, ext: 'wav' });
  const q = {
    id: 'q' + Math.random().toString(36).slice(2, 9),
    file: entry, path, name, size: bytes.length, ext: 'wav',
    duration: 0, status: 'ready', progress: 0,
    outPath: '', outName: '', outSize: 0, error: '', ms: 0,
    hue: nextHue(), tags: tags || null, analysis: null, tempo: null, trim: null, _buf: null,
  };
  state.queue.push(q);
  probeDuration(path).then((d) => { q.duration = d; renderQueue(); });
  return q;
}
async function djDialog(id) {
  const q = state.queue.find((v) => v.id === id);
  if (!q) return;
  const ov = dlg('<h3>DJ tools</h3><p>' + q.name + '</p>'
    + '<div class="rowbtns"><button class="btn primary" id="djAn">detect BPM + key</button></div>'
    + '<div id="djAnRes" style="margin:8px 0;color:var(--mut);font-size:12.5px">' + (q.analysis ? q.analysis.bpm + ' BPM · ' + q.analysis.key + ' (' + q.analysis.camelot + ')' : 'not analysed yet') + '</div>'
    + '<div class="field" style="margin-bottom:8px"><label>Tempo match on convert (RubberBand-style via atempo)</label>'
    + '<div style="display:flex;gap:8px;align-items:center"><input type="number" id="djBpm" min="60" max="220" step="0.5" value="' + (q.tempo ? q.tempo.to : (q.analysis ? q.analysis.bpm : 128)) + '" style="max-width:110px">'
    + '<label class="chk"><input type="checkbox" id="djTApply" ' + (q.tempo && q.tempo.apply ? 'checked' : '') + '> apply</label></div></div>'
    + '<div class="field" style="margin-bottom:8px"><label>Trim to range, seconds (TAC trimmer)</label>'
    + '<div style="display:flex;gap:8px;align-items:center"><input type="number" id="djTs" min="0" step="0.1" value="' + (q.trim ? q.trim.start : 0) + '" style="max-width:100px"><input type="number" id="djTe" min="0" step="0.1" value="' + (q.trim ? q.trim.end : 0) + '" placeholder="end" style="max-width:100px">'
    + '<label class="chk"><input type="checkbox" id="djTrApply" ' + (q.trim ? 'checked' : '') + '> apply</label></div></div>'
    + '<div class="field" style="margin-bottom:8px"><label>Silence split (mix → tracks)</label>'
    + '<div style="display:flex;gap:8px;align-items:center;margin-bottom:6px"><input type="number" id="djDb" value="-45" step="1" title="silence threshold dB" style="max-width:80px"><input type="number" id="djMs" value="0.6" step="0.1" title="min silence sec" style="max-width:80px"><button class="btn ghost" id="djSil">find</button></div>'
    + '<div id="djSegs" style="font-size:12px;color:var(--mut)">no scan yet</div></div>'
    + '<div class="field" style="margin-bottom:4px"><label>CUE sheet split (album + .cue → tracks, Flacon-style)</label>'
    + '<div class="rowbtns" style="margin:0"><input type="file" id="djCue" accept=".cue" hidden><button class="btn ghost" id="djCueBtn">choose .cue file</button></div>'
    + '<div id="djCueRes" style="font-size:12px;color:var(--mut;margin-top:6px"></div></div>'
    + '<div class="dbtns"><button class="btn primary" id="djSave">save settings</button><button class="btn ghost" id="djClose">close</button></div>');
  ov.querySelector('#djClose').onclick = () => ov.remove();
  ov.querySelector('#djAn').onclick = async () => {
    ov.querySelector('#djAnRes').textContent = 'analysing… (decode + onset + chroma)';
    try {
      const buf = await getBuffer(q);
      const b = detectBPM(buf);
      const k = detectKey(buf);
      q.analysis = { bpm: b.bpm, bpmConf: Math.round(b.confidence * 100), key: k.key, camelot: k.camelot, keyConf: Math.round(k.confidence * 100) };
      save(); renderQueue();
      ov.querySelector('#djAnRes').textContent = b.bpm + ' BPM (conf ' + q.analysis.bpmConf + '%) · ' + k.key + ' ' + k.camelot + ' (conf ' + q.analysis.keyConf + '%) — estimates, best on steady 4/4';
      elog('dj: ' + q.name + ' → ' + b.bpm + ' BPM, key ' + k.key + ' ' + k.camelot);
    } catch (e) { ov.querySelector('#djAnRes').textContent = 'analysis failed: ' + String(e && e.message || e).slice(0, 120); }
  };
  let lastSegs = [];
  const segsBox = ov.querySelector('#djSegs');
  const renderSegs = (segs, label) => {
    lastSegs = segs;
    if (!segs.length) { segsBox.textContent = 'nothing found — lower the dB threshold'; return; }
    if (segs.length < 2) { segsBox.textContent = 'single block only — nothing to split (' + segs[0].start.toFixed(1) + 's → ' + segs[0].end.toFixed(1) + 's)'; return; }
    segsBox.innerHTML = segs.map((s, i) => '<div>' + (i + 1) + '. ' + s.start.toFixed(1) + 's → ' + s.end.toFixed(1) + 's' + (s.title ? ' — ' + s.title : '') + '</div>').join('')
      + '<div class="rowbtns" style="margin-top:6px"><button class="btn primary" id="djSplitGo">split ' + segs.length + ' to queue (' + label + ')</button></div>';
    segsBox.querySelector('#djSplitGo').onclick = async () => {
      try {
        const buf = await getBuffer(q);
        const base = q.name.replace(/\.[^.]+$/, '');
        for (let i = 0; i < segs.length; i++) {
          const s = segs[i];
          const blob = encodeWavBlob(sliceBuffer(buf, s.start, s.end));
          const bytes = new Uint8Array(await blob.arrayBuffer());
          const nm = (s.title ? s.title : base + ' part ' + (i + 1)) + '.wav';
          await pushSegment(bytes, nm, s.title ? { title: s.title, artist: s.artist || '', album: s.album || '' } : null);
        }
        renderQueue(); updateGlobal();
        elog('dj: split ' + q.name + ' → ' + segs.length + ' segments in queue');
        ov.remove();
      } catch (e) { segsBox.textContent = 'split failed: ' + String(e && e.message || e).slice(0, 120); }
    };
  };
  ov.querySelector('#djSil').onclick = async () => {
    segsBox.textContent = 'scanning…';
    try {
      const buf = await getBuffer(q);
      renderSegs(findSilences(buf, { db: +ov.querySelector('#djDb').value || -45, minSilence: +ov.querySelector('#djMs').value || 0.6 }), 'wav');
    } catch (e) { segsBox.textContent = 'scan failed: ' + String(e && e.message || e).slice(0, 120); }
  };
  ov.querySelector('#djCueBtn').onclick = () => ov.querySelector('#djCue').click();
  ov.querySelector('#djCue').onchange = async (e) => {
    const f = e.target.files[0];
    if (!f) return;
    const box = ov.querySelector('#djCueRes');
    box.textContent = 'parsing cue…';
    try {
      const text = await f.text();
      const buf = await getBuffer(q);
      const tracks = parseCue(text, buf.duration);
      if (!tracks.length) { box.textContent = 'no tracks found in that .cue'; return; }
      box.textContent = tracks.length + ' tracks found';
      renderSegs(tracks, 'cue');
    } catch (err) { box.textContent = 'cue failed: ' + String(err && err.message || err).slice(0, 120); }
  };
  ov.querySelector('#djSave').onclick = () => {
    const to = +ov.querySelector('#djBpm').value || 0;
    const from = (q.analysis && q.analysis.bpm) || 0;
    q.tempo = (ov.querySelector('#djTApply').checked && from && to) ? { from, to, ratio: to / from } : null;
    const ts = +ov.querySelector('#djTs').value || 0;
    const te = +ov.querySelector('#djTe').value || 0;
    q.trim = (ov.querySelector('#djTrApply').checked && te > ts) ? { start: ts, end: te } : null;
    save(); renderQueue();
    elog('dj: settings saved for ' + q.name + (q.tempo ? ' tempo ' + from + '→' + to : '') + (q.trim ? ' trim ' + ts + '–' + te : ''));
    ov.remove();
  };
}

// ---------- preview (waveform + audio) ----------
async function previewItem(id) {
  const q = state.queue.find(v => v.id === id);
  if (!q) return;
  const path = q.outPath || q.path;
  if (!path) return;
  const url = toFileUrl(path);
  const ov = dlg('<h3>' + (q.outPath ? 'Output' : 'Source') + ' preview</h3>'
    + '<p>' + q.name + (q.outPath ? ' → ' + q.outName : '') + '</p>'
    + '<canvas class="wave" width="460" height="64"></canvas>'
    + '<audio controls src="' + url + '"></audio>'
    + '<div class="dbtns"><button class="btn primary">Close</button></div>');
  ov.querySelector('button').onclick = () => { ov.remove(); };
  try {
    const ab = await readBytes(path);
    const AC = window.AudioContext || window.webkitAudioContext;
    const ac = new AC();
    const buf = await ac.decodeAudioData(ab.slice(0));
    const ch = buf.getChannelData(0);
    const cv = ov.querySelector('canvas');
    const cx = cv.getContext('2d');
    const css = getComputedStyle(document.documentElement);
    cx.fillStyle = (css.getPropertyValue('--field2') || '#0f151f').trim();
    cx.fillRect(0, 0, cv.width, cv.height);
    const grad = cx.createLinearGradient(0, 0, cv.width, 0);
    grad.addColorStop(0, '#a8707c'); grad.addColorStop(.25, '#b39a72'); grad.addColorStop(.5, '#8aa886');
    grad.addColorStop(.75, '#78a2ab'); grad.addColorStop(1, '#8f8ab8');
    cx.fillStyle = grad;
    const step = Math.max(1, Math.floor(ch.length / cv.width));
    for (let x = 0; x < cv.width; x++) {
      let m = 0;
      for (let i = x * step; i < (x + 1) * step && i < ch.length; i += 7) m = Math.max(m, Math.abs(ch[i]));
      const h = Math.max(2, m * cv.height);
      cx.fillRect(x, (cv.height - h) / 2, 1, h);
    }
    ac.close();
  } catch {}
}

// ---------- settings UI ----------
function buildFormats() {
  const g = $('#fmtGrid');
  g.innerHTML = '';
  for (const it of FORMATS) {
    const b = document.createElement('button');
    b.className = 'fmt' + (state.format === it.f ? ' sel' : '');
    b.dataset.f = it.f;
    b.innerHTML = '<span class="dot" style="background:linear-gradient(135deg,' + currentFmt(it.f).c1 + ',' + currentFmt(it.f).c2 + ')"></span>'
      + '<span class="top"><span class="chip">to ' + it.f + '</span>' + (it.isNew ? '<span class="new">NEW</span>' : '') + '</span>'
      + '<small>' + it.d + (it.apeNote ? ' — .ape sources convert to anything; .ape output needs classic FlicFlac' : ' — drop files here') + '</small>';
    b.onclick = () => { state.format = it.f; save(); buildFormats(); renderQueue(); elog('$ target = ' + it.f); };
    // faithful Method 3: the native drop router (bridge.js) reads the card
    // under the cursor and converts straight to it.
    g.appendChild(b);
  }
  $('#mp3Box').style.display = state.format === 'MP3' ? '' : 'none';
  $('#oggBox').style.display = state.format === 'OGG' ? '' : 'none';
  $('#flacBox').style.display = state.format === 'FLAC' ? '' : 'none';
  $('#apeBox').style.display = state.format === 'APE' ? '' : 'none';
  $('#m4aBox').style.display = (state.format === 'M4A' || state.format === 'OPUS') ? '' : 'none';
}

function bindSettings() {
  const s = state.settings;
  const presetSel = $('#presetSel');
  presetSel.innerHTML = '';
  for (const p of MP3_PRESETS) {
    const o = document.createElement('option');
    o.value = p.label; o.textContent = p.label
      + (p.mode === 'CBR' ? ' — CBR ' + p.kbps + ' kbps' : p.mode === 'VBR' ? ' — VBR level ' + p.vbr : '');
    presetSel.appendChild(o);
  }
  presetSel.value = s.mp3Preset in Object.fromEntries(MP3_PRESETS.map(p => [p.label, 1])) ? s.mp3Preset : 'Custom';
  if (!MP3_PRESETS.some(p => p.label === presetSel.value)) presetSel.value = 'Custom';

  const sync = () => {
    $('#cbrBtn').classList.toggle('primary', s.mp3Mode === 'CBR');
    $('#vbrBtn').classList.toggle('primary', s.mp3Mode === 'VBR');
    $('#kbpsRow').style.display = s.mp3Mode === 'CBR' ? '' : 'none';
    $('#vbrRow').style.display = s.mp3Mode === 'VBR' ? '' : 'none';
    $('#kbpsVal').textContent = s.mp3Kbps + ' kbps';
    $('#kbps').value = s.mp3Kbps;
    $('#vbrVal').textContent = 'level ' + s.vbrLevel + ' (0 best · 9 smallest)';
    $('#vbr').value = s.vbrLevel;
    $('#oggVal').textContent = s.oggQuality + ' / 10';
    $('#oggQ').value = s.oggQuality;
    $('#flacVal').textContent = s.flacLevel + ' / 8';
    $('#flacQ').value = s.flacLevel;
    $('#srVal').textContent = s.sampleRate === '0' ? 'keep source' : s.sampleRate + ' Hz';
    $('#volVal').textContent = s.volume + '%';
  };
  presetSel.onchange = () => {
    const p = MP3_PRESETS.find(x => x.label === presetSel.value);
    s.mp3Preset = p.label;
    if (p.mode) { s.mp3Mode = p.mode; if (p.kbps) s.mp3Kbps = p.kbps; if (p.vbr != null) s.vbrLevel = p.vbr; }
    save(); sync(); elog('$ mp3 preset: ' + p.label);
  };
  $('#cbrBtn').onclick = () => { s.mp3Mode = 'CBR'; s.mp3Preset = 'Custom'; presetSel.value = 'Custom'; save(); sync(); };
  $('#vbrBtn').onclick = () => { s.mp3Mode = 'VBR'; s.mp3Preset = 'Custom'; presetSel.value = 'Custom'; save(); sync(); };
  $('#kbps').oninput = (e) => { s.mp3Kbps = +e.target.value; s.mp3Preset = 'Custom'; presetSel.value = 'Custom'; save(); sync(); };
  $('#vbr').oninput = (e) => { s.vbrLevel = +e.target.value; s.mp3Preset = 'Custom'; presetSel.value = 'Custom'; save(); sync(); };
  $('#oggQ').oninput = (e) => { s.oggQuality = +e.target.value; save(); sync(); };
  $('#flacQ').oninput = (e) => { s.flacLevel = +e.target.value; save(); sync(); };
  $('#apeQ').oninput = (e) => { s.apeLevel = +e.target.value; $('#apeVal').textContent = s.apeLevel; save(); };
  $('#opusQ').oninput = (e) => { s.opusBitrate = +e.target.value; $('#opusVal').textContent = s.opusBitrate + ' kbps'; save(); };
  $('#aacQ').oninput = (e) => { s.aacBitrate = +e.target.value; $('#aacVal').textContent = s.aacBitrate + ' kbps'; save(); };
  $('#sr').onchange = (e) => { s.sampleRate = e.target.value; save(); sync(); };
  $('#ch').onchange = (e) => { s.channels = e.target.value; save(); };
  $('#vol').oninput = (e) => { s.volume = +e.target.value; save(); sync(); };
  $('#norm').onchange = (e) => { s.normalize = e.target.checked; save(); };
  $('#artist').oninput = (e) => { s.artist = e.target.value; save(); };
  $('#yearAuto').onchange = (e) => { s.yearAuto = e.target.checked; $('#year').disabled = s.yearAuto; save(); };
  $('#year').oninput = (e) => { s.year = e.target.value; save(); };
  const chk = (id, key) => { $(id).checked = !!s[key]; $(id).onchange = (e) => { s[key] = e.target.checked; save(); elog('$ ' + key + ' = ' + s[key]); }; };
  chk('#delChk', 'deleteInput'); chk('#autoChk', 'autoDownload');
  chk('#abortChk', 'abortOnError'); chk('#suppChk', 'suppressErrors');
  chk('#ptChk', 'preserveTags'); chk('#paChk', 'preserveArt');
  $('#workers').value = String(s.concurrency || 2);
  $('#wkVal').textContent = (s.concurrency || 2) + ' worker(s)';
  $('#workers').onchange = (e) => { s.concurrency = +e.target.value || 2; setMaxInstances(s.concurrency); save(); $('#wkVal').textContent = s.concurrency + ' worker(s)'; elog('$ concurrency = ' + s.concurrency); };
  // init values
  $('#apeQ').value = s.apeLevel; $('#apeVal').textContent = s.apeLevel;
  $('#opusQ').value = s.opusBitrate; $('#opusVal').textContent = s.opusBitrate + ' kbps';
  $('#aacQ').value = s.aacBitrate; $('#aacVal').textContent = s.aacBitrate + ' kbps';
  $('#sr').value = s.sampleRate; $('#ch').value = s.channels; $('#vol').value = s.volume;
  $('#norm').checked = s.normalize;
  $('#artist').value = s.artist; $('#yearAuto').checked = s.yearAuto;
  $('#year').value = s.year; $('#year').disabled = s.yearAuto;
  sync();
}

// ---------- context menu (F8 / right-click, faithful settings menu) ----------
function closeCtx() { const c = $('.ctx'); if (c) c.remove(); }
function showMenu(x, y) {
  closeCtx();
  const c = document.createElement('div');
  c.className = 'ctx';
  c.innerHTML = '<button data-a="presets">MP3 presets…</button>'
    + '<button data-a="out">Choose output folder…</button>'
    + '<button data-a="open">Open output folder</button>'
    + '<button data-a="dl">Save all as ZIP</button>'
    + '<button data-a="cfg">Export settings JSON</button>'
    + '<button data-a="imp">Import settings JSON</button><hr>'
    + '<button data-a="log">Toggle log</button>'
    + '<button data-a="about">About FlicFlac 2.0</button>';
  document.body.appendChild(c);
  c.style.left = Math.min(x, innerWidth - 250) + 'px';
  c.style.top = Math.min(y, innerHeight - 260) + 'px';
  c.onclick = async (e) => {
    const b = e.target.closest('button'); if (!b) return;
    closeCtx();
    const a = b.dataset.a;
    if (a === 'about') about();
    else if (a === 'out') chooseOutputFolder();
    else if (a === 'open') openOutput();
    else if (a === 'dl') downloadZip();
    else if (a === 'log') { const d = $('#logBox'); d.open = !d.open; }
    else if (a === 'presets') { $('#presetSel').focus(); $('#presetSel').scrollIntoView({ behavior: 'smooth', block: 'center' }); }
    else if (a === 'cfg') {
      const txt = JSON.stringify({ format: state.format, settings: state.settings }, null, 2);
      saveBytes('flic-flac-config.json', new TextEncoder().encode(txt)).catch(() => {});
    }
    else if (a === 'imp') $('#importFile').click();
  };
  setTimeout(() => document.addEventListener('click', closeCtx, { once: true }), 0);
}

function about() {
  dlg('<h3>FliC-FlaC 2.0</h3><p>Faithful re-creation of <b>FlicFlac 1.11</b> by Danny Ben Shitrit — tiny portable audio converter (WAV FLAC MP3 OGG APE M4A AAC).<br><br>'
    + 'Original used flac.exe · lame.exe · oggenc/oggdec · MAC.exe · faad.exe via temp folder + INI. '
    + 'This desktop build replaces them with one native FFmpeg engine, a portable ffmpeg.exe that reads and writes real file paths (no WASM, no temporary copies), same conversion map (incl. two-step hybrids as one pass) plus NEW M4A/OPUS outputs, loudness normalize, resample, batch ZIP, waveforms and rainbow progress. It runs fully offline.<br><br>'
    + 'Power features, inspired by TAudioConverter/fre:ac/LameXP: <b>parallel workers</b> (up to 6 simultaneous encoders), <b>video audio extraction</b> (MP4/MKV/WEBM…), <b>keep source tags + cover art</b>, <b>keyless auto-tag</b> (MusicBrainz + cover art + synced .lrc lyrics via the tag button), and <b>DJ tools</b> (BPM + musical-key detect, tempo match, trimmer, silence and CUE-sheet splitting via the DJ button).<br><br>'
    + 'Usage stays faithful: pick a target, Select files — or drag files/folders onto the big button or straight onto a format card. Right-click anywhere for the settings menu (F8 works too). Converted files land next to their source by default; the top menu bar (File, Edit, Options, Help) holds the output folder and the basic options.</p>'
    + '<div class="dbtns"><button class="btn primary" onclick="this.closest(\'.overlay\').remove()">Close</button></div>');
}

// ---------- themes ----------
function buildThemePanel() {
  const p = $('#themePanel');
  p.innerHTML = '<h3>color theme · logo · sprites</h3>';
  for (const t of THEMES) {
    const b = document.createElement('button');
    b.className = 'trow' + (state.settings.theme === t.id ? ' sel' : '');
    b.innerHTML = '<span class="sw">' + t.palette.map(c => '<i style="background:' + c + '"></i>').join('') + '</span>'
      + '<span><b>' + t.name + '</b><small>' + t.desc + '</small></span>';
    b.onclick = () => {
      state.settings.theme = t.id; save();
      applyTheme(t.id);
      buildFormats(); renderQueue();
      [...p.querySelectorAll('.trow')].forEach(x => x.classList.remove('sel'));
      b.classList.add('sel');
      elog('$ theme = ' + t.name);
    };
    p.appendChild(b);
  }
}

// ---------- output folder ----------
function updateOutUI() {
  const s = state.settings;
  const custom = s.outputMode === 'custom' && !!s.outputDir;
  const txt = custom ? s.outputDir : 'the folder of each source file';
  const a = $('#outModeText'); if (a) a.textContent = txt;
  const b = $('#outModePill');
  if (b) {
    b.textContent = 'output: ' + (custom ? s.outputDir : 'next to source');
    b.title = custom ? s.outputDir : 'each converted file lands next to its source file';
  }
}
function setOutputMode(mode, dir) {
  state.settings.outputMode = mode;
  if (dir !== undefined) state.settings.outputDir = dir;
  save(); updateOutUI();
  elog('$ output folder = ' + (mode === 'custom' ? state.settings.outputDir : 'next to each source file'));
}
async function chooseOutputFolder() {
  try {
    const d = await pickOutputFolder(state.settings.outputDir);
    if (d) setOutputMode('custom', d);
  } catch (e) {
    elog('ERR output folder: ' + String(e && e.message || e));
  }
}
function openOutput() {
  const s = state.settings;
  let dir = s.outputMode === 'custom' ? s.outputDir : '';
  if (!dir) {
    const q = state.queue.filter((x) => x.outPath).slice(-1)[0] || state.queue[0];
    if (q) dir = String(q.outPath || q.path).replace(/[\\/][^\\/]*$/, '');
  }
  openFolder(dir || s.outputDir || '.');
}

// ---------- menu bar (File / Edit / Options / Help) ----------
let mdrop = null;
function closeMenus() {
  if (mdrop) { mdrop.remove(); mdrop = null; }
  $$('.mbtn').forEach((b) => b.classList.remove('on'));
}
function setOpt(key, val) {
  state.settings[key] = val;
  if (key === 'concurrency') setMaxInstances(val);
  save(); bindSettings(); updateOutUI(); renderQueue();
  elog('$ ' + key + ' = ' + val);
}
function applyPreset(label) {
  const p = MP3_PRESETS.find((x) => x.label === label);
  if (!p || !p.mode) return;
  const s = state.settings;
  s.mp3Preset = p.label; s.mp3Mode = p.mode;
  if (p.kbps) s.mp3Kbps = p.kbps;
  if (p.vbr != null) s.vbrLevel = p.vbr;
  save(); bindSettings(); elog('$ mp3 preset: ' + p.label);
}
function exportSettings() {
  const txt = JSON.stringify({ format: state.format, settings: state.settings }, null, 2);
  saveBytes('flic-flac-config.json', new TextEncoder().encode(txt))
    .then((t) => { if (t) elog('save: config → ' + t); })
    .catch((e) => elog('ERR export: ' + String(e && e.message || e)));
}
async function resetOptions() {
  const a = await confirm4('Restore default options', 'Reset every option to its default value?');
  if (a !== 'Yes' && a !== 'YesAll') return;
  Object.assign(state.settings, {
    mp3Preset: 'CD Quality 192', mp3Mode: 'CBR', mp3Kbps: 192, vbrLevel: 4,
    oggQuality: 5, flacLevel: 5, apeLevel: 2000, opusBitrate: 128, aacBitrate: 192,
    sampleRate: '0', channels: '0', volume: 100, normalize: false,
    deleteInput: false, autoDownload: true, abortOnError: true, suppressErrors: false,
    concurrency: 2, preserveTags: true, preserveArt: true, overwrite: false,
    outputMode: 'origin', outputDir: '',
  });
  setMaxInstances(state.settings.concurrency);
  save(); bindSettings(); updateOutUI(); renderQueue();
  elog('$ options restored to defaults');
}
function volumeDialog() {
  const ov = dlg('<h3>Volume</h3><p>Changes the loudness of every converted file. 100% keeps the source level.</p>'
    + '<div class="field"><label>Volume · <span id="vVal">' + state.settings.volume + '%</span></label>'
    + '<input type="range" id="vRange" min="10" max="200" step="5" value="' + state.settings.volume + '"></div>'
    + '<div class="dbtns"><button class="btn ghost" id="vCancel">cancel</button><button class="btn primary" id="vOk">apply</button></div>');
  const r = ov.querySelector('#vRange');
  r.oninput = () => { ov.querySelector('#vVal').textContent = r.value + '%'; };
  ov.querySelector('#vCancel').onclick = () => ov.remove();
  ov.querySelector('#vOk').onclick = () => { ov.remove(); setOpt('volume', +r.value); };
}

function menuModel() {
  const s = state.settings;
  const radio = (label, on, act) => ({ label, type: 'radio', on: !!on, act });
  const check = (label, on, act) => ({ label, type: 'check', on: !!on, act });
  return {
    file: [
      { label: 'Add files…', hint: 'Ctrl+O', act: addViaDialog },
      { label: 'Add folder…', act: addFolderViaDialog },
      { sep: 1 },
      { header: 'output folder' },
      radio('Next to each source file', s.outputMode !== 'custom', () => setOutputMode('origin')),
      radio(s.outputDir ? 'Fixed folder: ' + s.outputDir : 'Choose a fixed folder…', s.outputMode === 'custom', chooseOutputFolder),
      { label: 'Open output folder', act: openOutput },
      { sep: 1 },
      { label: 'Save all as ZIP…', act: () => downloadZip() },
      { sep: 1 },
      { label: 'Export settings…', act: exportSettings },
      { label: 'Import settings…', act: () => $('#importFile').click() },
    ],
    edit: [
      { label: 'Remove finished from queue', act: () => { state.queue = state.queue.filter((q) => !q.outPath); renderQueue(); updateGlobal(true); } },
      { label: 'Clear queue', act: () => { if (state.converting) return; state.queue = []; renderQueue(); updateGlobal(true); elog('$ queue cleared'); } },
      { sep: 1 },
      { label: 'Restore default options', act: resetOptions },
    ],
    options: [
      { header: 'output' },
      check('Overwrite existing files', s.overwrite, () => setOpt('overwrite', !s.overwrite)),
      check('Delete input after convert', s.deleteInput, () => setOpt('deleteInput', !s.deleteInput)),
      { sep: 1 },
      { header: 'tags and cover art' },
      check('Keep source tags', s.preserveTags, () => setOpt('preserveTags', !s.preserveTags)),
      check('Copy cover art', s.preserveArt, () => setOpt('preserveArt', !s.preserveArt)),
      { sep: 1 },
      { header: 'audio' },
      radio('Sample rate: keep source', s.sampleRate === '0', () => setOpt('sampleRate', '0')),
      radio('Sample rate: 44100 Hz', s.sampleRate === '44100', () => setOpt('sampleRate', '44100')),
      radio('Sample rate: 48000 Hz', s.sampleRate === '48000', () => setOpt('sampleRate', '48000')),
      radio('Sample rate: 22050 Hz', s.sampleRate === '22050', () => setOpt('sampleRate', '22050')),
      radio('Sample rate: 96000 Hz', s.sampleRate === '96000', () => setOpt('sampleRate', '96000')),
      radio('Channels: keep source', s.channels === '0', () => setOpt('channels', '0')),
      radio('Channels: mono', s.channels === '1', () => setOpt('channels', '1')),
      radio('Channels: stereo', s.channels === '2', () => setOpt('channels', '2')),
      check('Loudness normalize (-16 LUFS)', s.normalize, () => setOpt('normalize', !s.normalize)),
      { label: 'Volume… (' + s.volume + '%)', act: volumeDialog },
      { sep: 1 },
      { header: 'mp3 quality' },
      ...MP3_PRESETS.filter((p) => p.mode).map((p) => radio(
        p.label + (p.mode === 'CBR' ? ' · ' + p.kbps + ' kbps' : ' · VBR level ' + p.vbr),
        s.mp3Preset === p.label,
        () => applyPreset(p.label)
      )),
      { sep: 1 },
      { header: 'performance' },
      ...[1, 2, 3, 4, 5, 6].map((n) => radio(
        n + (n === 1 ? ' worker' : ' workers'),
        s.concurrency === n,
        () => setOpt('concurrency', n)
      )),
    ],
    help: [
      { label: 'About FliC-FlaC 2.0', act: about },
      check('Show engine log', !!($('#logBox') && $('#logBox').open), () => {
        const d = $('#logBox'); if (d) d.open = !d.open;
      }),
    ],
  };
}

function openMenu(name, btn) {
  const wasOpen = mdrop && mdrop.dataset.menu === name;
  closeMenus();
  if (wasOpen) return;
  const items = menuModel()[name];
  if (!items) return;
  const el = document.createElement('div');
  el.className = 'mdrop';
  el.dataset.menu = name;
  el.innerHTML = items.map((it, i) => {
    if (it.sep) return '<hr>';
    if (it.header) return '<div class="mhead">' + it.header + '</div>';
    const mk = it.type === 'check' ? (it.on ? '\u2713' : '') : it.type === 'radio' ? (it.on ? '\u25cf' : '') : '';
    return '<button class="mrow" data-i="' + i + '"><span class="mk">' + mk + '</span>'
      + '<span class="lb">' + it.label + '</span>'
      + (it.hint ? '<span class="hk">' + it.hint + '</span>' : '') + '</button>';
  }).join('');
  document.body.appendChild(el);
  const r = btn.getBoundingClientRect();
  el.style.left = Math.max(8, Math.min(r.left, innerWidth - el.offsetWidth - 8)) + 'px';
  el.style.top = Math.max(8, Math.min(r.bottom + 6, innerHeight - el.offsetHeight - 8)) + 'px';
  btn.classList.add('on');
  mdrop = el;
  el.onclick = (e) => {
    const b = e.target.closest('.mrow');
    if (!b) return;
    const it = items[+b.dataset.i];
    closeMenus();
    try { if (it && it.act) it.act(); } catch (err) { elog('ERR menu: ' + String(err && err.message || err)); }
  };
}

// ---------- boot ----------
export function boot() {
  load();
  applyTheme(state.settings.theme || 'midnight');
  buildThemePanel();
  // header buttons
  $('#menuBtn').onclick = (e) => showMenu(e.clientX - 200, e.clientY + 10);
  document.addEventListener('contextmenu', (e) => {
    if (e.target.closest('input,select,textarea,audio')) return;
    e.preventDefault(); showMenu(e.clientX, e.clientY);
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'F8') { e.preventDefault(); showMenu(innerWidth - 260, 120); }
  });
  $('#aboutBtn').onclick = about;
  $('#outChooseBtn').onclick = chooseOutputFolder;
  $('#outOpenBtn').onclick = openOutput;
  $$('.mbtn').forEach((b) => {
    b.onclick = (e) => { e.stopPropagation(); openMenu(b.dataset.menu, b); };
  });
  document.addEventListener('click', (e) => {
    if (mdrop && !e.target.closest('.mdrop') && !e.target.closest('.mbtn')) closeMenus();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeMenus();
    if ((e.ctrlKey || e.metaKey) && (e.key === 'o' || e.key === 'O')) { e.preventDefault(); addViaDialog(); }
  });
  $('#themeBtn').onclick = (e) => {
    e.stopPropagation();
    const p = $('#themePanel');
    p.hidden = !p.hidden;
  };
  document.addEventListener('click', (e) => {
    const p = $('#themePanel');
    if (p && !p.hidden && !e.target.closest('#themePanel') && !e.target.closest('#themeBtn')) p.hidden = true;
  });
  $('#importFile').onchange = async (e) => {
    const f = e.target.files[0]; if (!f) return;
    try {
      const o = JSON.parse(await f.text());
      if (o.settings) Object.assign(state.settings, o.settings);
      if (o.format) state.format = o.format;
      save(); buildFormats(); bindSettings(); renderQueue();
      elog('$ config imported');
    } catch { await alertBox('Import failed', 'That file is not valid settings JSON.'); }
  };

  buildFormats(); bindSettings(); renderQueue(); updateGlobal(true);
  setMaxInstances(state.settings.concurrency || 2);
  try { $('#subEl').textContent = window.root && window.root.tagline ? String(window.root.tagline) : $('#subEl').textContent; } catch {}

  const drop = $('#dropEl');
  drop.onclick = addViaDialog;
  $('#addBtn').onclick = addViaDialog;
  $('#folderBtn').onclick = addFolderViaDialog;
  document.addEventListener('dragover', (e) => e.preventDefault());
  installDropHandler(async (paths, x, y) => {
    drop.classList.remove('over');
    const hit = document.elementFromPoint(x, y);
    const card = hit && hit.closest ? hit.closest('.fmt') : null;
    if (card && card.dataset.f) {
      state.format = card.dataset.f; save(); buildFormats();
      await addPaths(paths);
      renderQueue();
      convertAll();
    } else {
      await addPaths(paths);
    }
  }).catch((e) => elog('ERR drop handler: ' + String(e && e.message || e)));
  window.__flicDropHover = (on) => drop.classList.toggle('over', !!on);
  updateOutUI();
  engineState().then((info) => {
    state.engine = info;
    if (info && info.found) elog('$ ffmpeg: ' + info.version + ' (' + info.source + ')')
    else elog('$ ffmpeg NOT found — put ffmpeg.exe next to the app exe, or install it on PATH');
  }).catch(() => {});

  $('#convertBtn').onclick = convertAll;
  $('#stopBtn').onclick = () => {
    state.stopFlag = true;
    cancelAll().then((n) => elog('$ stop requested — ' + n + ' running job(s) cancelled'));
  };
  $('#clearBtn').onclick = () => { if (state.converting) return; state.queue = []; renderQueue(); updateGlobal(true); elog('$ queue cleared'); };
  $('#zipBtn').onclick = downloadZip;
  $('#wipeBtn').onclick = () => { state.queue = state.queue.filter(q => !q.outPath); renderQueue(); updateGlobal(true); };

  // engine logger -> panel
  import('./converter.js').then(m => m.setLogger((...a) => elog(...a)));
  elog('FliC-FlaC 2.0 ready. Target=' + state.format + ' Theme=' + themeById(state.settings.theme).name + '. Engine loads on first convert.');
  elog('tip: drop files onto a format card to convert straight to it (classic Method 3).');
}
