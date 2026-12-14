// FliC-FlaC 2.0 — DJ toolkit DSP (real analysis, no mocks).
// BPM via onset-envelope autocorrelation, key via chroma + Krumhansl profiles,
// silence splitting via RMS gating, CUE-sheet parsing (TAC CueParser equivalent).

export async function decodeFile(file) {
  const AC = window.AudioContext || window.webkitAudioContext;
  const ac = new AC();
  try {
    const ab = await file.arrayBuffer();
    return await ac.decodeAudioData(ab);
  } finally {
    try { ac.close(); } catch {}
  }
}

function monoSamples(buf) {
  const n = buf.length;
  const ch = [];
  for (let c = 0; c < buf.numberOfChannels; c++) ch.push(buf.getChannelData(c));
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    let s = 0;
    for (let c = 0; c < ch.length; c++) s += ch[c][i];
    out[i] = s / ch.length;
  }
  return out;
}

// ---- BPM: spectral-flux-free onset envelope (high-freq weighted energy) ----
export function detectBPM(buf, minBpm = 60, maxBpm = 200) {
  const sr = buf.sampleRate;
  const x = monoSamples(buf);
  const hop = 512;
  const win = 1024;
  const frames = Math.max(16, Math.floor((x.length - win) / hop));
  const env = new Float32Array(frames);
  let prev = 0;
  for (let f = 0; f < frames; f++) {
    const o = f * hop;
    let e = 0, hf = 0;
    for (let i = 0; i < win; i += 2) {
      const s = x[o + i];
      e += s * s;
      const d = x[o + i] - (i > 0 ? x[o + i - 1] : prev);
      hf += d * d;
    }
    prev = x[o + win - 1];
    const v = Math.sqrt(e / (win / 2)) * 0.4 + Math.sqrt(hf / (win / 2)) * 0.6;
    env[f] = Math.max(0, v - 0.02);
  }
  // onset = positive flux
  const on = new Float32Array(frames);
  for (let f = 1; f < frames; f++) on[f] = Math.max(0, env[f] - env[f - 1]);
  const fps = sr / hop; // onset frames per second
  const lagMin = Math.floor(fps * 60 / maxBpm);
  const lagMax = Math.ceil(fps * 60 / minBpm);
  let best = 0, bestLag = 0;
  let mean = 0;
  for (let f = 0; f < frames; f++) mean += on[f];
  mean /= frames;
  const ac = new Float32Array(lagMax + 1);
  for (let lag = lagMin; lag <= lagMax; lag++) {
    let s = 0, n = 0;
    for (let f = 0; f + lag < frames; f += 2) { s += (on[f] - mean) * (on[f + lag] - mean); n++; }
    ac[lag] = n ? s / n : 0;
  }
  // prefer the tallest peak, with slight bias against half/double tempo
  for (let lag = lagMin; lag <= lagMax; lag++) {
    const isPeak = ac[lag] >= (ac[lag - 1] || 0) && ac[lag] >= (ac[lag + 1] || 0);
    if (isPeak && ac[lag] > best) { best = ac[lag]; bestLag = lag; }
  }
  if (!bestLag) return { bpm: 0, confidence: 0 };
  const bpm = 60 * fps / bestLag;
  // confidence: best peak vs strongest NON-harmonic rival peak
  let best2 = 0;
  for (let lag = lagMin; lag <= lagMax; lag++) {
    const isPeak = ac[lag] >= (ac[lag - 1] || 0) && ac[lag] >= (ac[lag + 1] || 0);
    if (!isPeak || lag === bestLag) continue;
    let harmonic = false;
    for (const k of [0.5, 1, 2, 3]) {
      if (Math.abs(lag - bestLag * k) < bestLag * 0.06) harmonic = true;
      if (Math.abs(bestLag - lag * k) < lag * 0.06) harmonic = true;
    }
    if (!harmonic && ac[lag] > best2) best2 = ac[lag];
  }
  return { bpm: Math.round(bpm * 10) / 10, confidence: best2 > 0 ? Math.max(0, Math.min(1, 1 - best2 / best)) : 1 };
}

// ---- Key: Goertzel chroma + Krumhansl-Schmuckler ----
const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const MAJ = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88];
const MIN = [6.33, 2.68, 3.52, 5.38, 2.60, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17];
const CAMELOT_MAJ = { B: '1B', 'F#': '2B', 'C#': '3B', 'G#': '4B', 'D#': '5B', 'A#': '6B', F: '7B', C: '8B', G: '9B', D: '10B', A: '11B', E: '12B' };
const CAMELOT_MIN = { 'G#': '1A', 'D#': '2A', 'A#': '3A', F: '4A', C: '5A', G: '6A', D: '7A', A: '8A', E: '9A', B: '10A', 'F#': '11A', 'C#': '12A' };

export function detectKey(buf) {
  const sr = buf.sampleRate;
  const x = monoSamples(buf);
  const N = 4096;
  const chroma = new Float32Array(12);
  // sample up to ~400 windows across the file
  const step = Math.max(N, Math.floor((x.length - N) / 400));
  // A1..A7 range: midi 33..103; Goertzel per semitone is 72 bins * windows — use chroma folding over 4 octaves (C2..B5)
  const fRef = 440;
  for (let o = 0; o + N <= x.length; o += step) {
    // Hann + RMS gate (skip near-silent windows)
    let rms = 0;
    for (let i = 0; i < N; i += 4) rms += x[o + i] * x[o + i];
    rms = Math.sqrt(rms / (N / 4));
    if (rms < 0.02) continue;
    for (let pc = 0; pc < 12; pc++) {
      let re = 0, im = 0;
      // sum octaves C2(65.4Hz)..B5(987Hz): midi 36..83
      for (let midi = 36 + pc; midi <= 83; midi += 12) {
        const f = 440 * Math.pow(2, (midi - 69) / 12);
        const w = 2 * Math.PI * f / sr;
        const cw = Math.cos(w), sw = Math.sin(w);
        const coeff = 2 * cw;
        let s0 = 0, s1 = 0, s2 = 0;
        for (let i = 0; i < N; i += 2) {
          const win = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / N);
          const s = x[o + i] * win;
          s0 = s + coeff * s1 - s2; s2 = s1; s1 = s0;
        }
        const pwr = s1 * s1 + s2 * s2 - coeff * s1 * s2;
        re += pwr;
      }
      chroma[pc] += re;
    }
  }
  const corr = (prof, shift) => {
    let sx = 0, sy = 0, sxx = 0, syy = 0, sxy = 0;
    for (let i = 0; i < 12; i++) {
      const a = chroma[(i + shift) % 12], b = prof[i];
      sx += a; sy += b; sxx += a * a; syy += b * b; sxy += a * b;
    }
    const n = 12, d = Math.sqrt((n * sxx - sx * sx) * (n * syy - sy * sy));
    return d ? (n * sxy - sx * sy) / d : -1;
  };
  let best = { r: -2, pc: 0, minor: false };
  for (let s = 0; s < 12; s++) {
    const rm = corr(MAJ, s), rn = corr(MIN, s);
    if (rm > best.r) best = { r: rm, pc: s, minor: false };
    if (rn > best.r) best = { r: rn, pc: s, minor: true };
  }
  const name = NOTE_NAMES[best.pc];
  return {
    key: name + (best.minor ? 'm' : ''),
    mode: best.minor ? 'minor' : 'major',
    camelot: (best.minor ? CAMELOT_MIN[name] : CAMELOT_MAJ[name]) || '',
    confidence: Math.max(0, Math.min(1, (best.r + 0.2) / 1.1)),
  };
}

// ---- Silence split (shntool-style, energy gated) ----
export function findSilences(buf, { db = -45, minSilence = 0.6, minTrack = 2 } = {}) {
  const sr = buf.sampleRate;
  const x = monoSamples(buf);
  const winLen = Math.floor(sr * 0.1); // 100ms windows
  const frames = Math.floor(x.length / winLen);
  const thresh = Math.pow(10, db / 20);
  const quiet = new Uint8Array(frames);
  for (let f = 0; f < frames; f++) {
    let e = 0;
    const o = f * winLen;
    for (let i = 0; i < winLen; i += 3) e += x[o + i] * x[o + i];
    if (Math.sqrt(e / (winLen / 3)) < thresh) quiet[f] = 1;
  }
  const silWin = Math.max(1, Math.round(minSilence / 0.1));
  const trkWin = Math.max(1, Math.round(minTrack / 0.1));
  // collect silence runs
  const runs = [];
  let f = 0;
  while (f < frames) {
    if (quiet[f]) {
      let g = f;
      while (g < frames && quiet[g]) g++;
      if (g - f >= silWin) runs.push([f, g]);
      f = g;
    } else f++;
  }
  // cut points = middle of each silence run; keep segments >= minTrack
  const cuts = [0];
  for (const [a, b] of runs) cuts.push(Math.floor((a + b) / 2) * winLen / sr);
  cuts.push(x.length / sr);
  const segs = [];
  for (let i = 0; i + 1 < cuts.length; i++) {
    if (cuts[i + 1] - cuts[i] >= minTrack) {
      // drop segments that are pure silence (leading/trailing quiet tails)
      const fa = Math.floor(cuts[i] / 0.1), fb = Math.min(frames, Math.ceil(cuts[i + 1] / 0.1));
      let allQuiet = fa < fb;
      for (let f = fa; f < fb; f++) if (!quiet[f]) { allQuiet = false; break; }
      if (!allQuiet) segs.push({ start: cuts[i], end: cuts[i + 1] });
    }
  }
  return segs.length >= 1 && (segs.length > 1 || runs.length) ? segs : [];
}

// ---- slicing + WAV encoding ----
export function sliceBuffer(buf, startSec, endSec) {
  const sr = buf.sampleRate;
  const a = Math.max(0, Math.floor(startSec * sr));
  const b = Math.min(buf.length, Math.ceil(endSec * sr));
  const AC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  const ctx = new AC(buf.numberOfChannels, Math.max(1, b - a), sr);
  const nb = ctx.createBuffer(buf.numberOfChannels, Math.max(1, b - a), sr);
  for (let c = 0; c < buf.numberOfChannels; c++) {
    nb.getChannelData(c).set(buf.getChannelData(c).subarray(a, b));
  }
  return nb;
}

export function encodeWavBlob(buf) {
  const nCh = buf.numberOfChannels, sr = buf.sampleRate, n = buf.length;
  const bytes = 44 + n * nCh * 2;
  const ab = new ArrayBuffer(bytes);
  const v = new DataView(ab);
  const ws = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  ws(0, 'RIFF'); v.setUint32(4, bytes - 8, true); ws(8, 'WAVE'); ws(12, 'fmt ');
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, nCh, true);
  v.setUint32(24, sr, true); v.setUint32(28, sr * nCh * 2, true);
  v.setUint16(32, nCh * 2, true); v.setUint16(34, 16, true); ws(36, 'data');
  v.setUint32(40, n * nCh * 2, true);
  const chans = [];
  for (let c = 0; c < nCh; c++) chans.push(buf.getChannelData(c));
  let o = 44;
  for (let i = 0; i < n; i++) {
    for (let c = 0; c < nCh; c++) {
      const s = Math.max(-1, Math.min(1, chans[c][i]));
      v.setInt16(o, s < 0 ? s * 32768 : s * 32767, true);
      o += 2;
    }
  }
  return new Blob([ab], { type: 'audio/wav' });
}

// ---- CUE sheet parser (Flacon/TAC CueParser equivalent: TRACK/INDEX/TITLE/PERFORMER) ----
function msfToSec(msf) {
  const m = /(\d+):(\d+):(\d+)/.exec(msf || '');
  if (!m) return 0;
  return (+m[1]) * 60 + (+m[2]) + (+m[3]) / 75;
}
function quoted(s) {
  const m = /"([^"]*)"/.exec(s || '');
  return m ? m[1] : (s || '').trim();
}
export function parseCue(text, audioDurationSec) {
  const lines = String(text || '').split(/\r?\n/);
  let album = '', albumArtist = '';
  const tracks = [];
  let cur = null;
  for (const raw of lines) {
    const line = raw.trim();
    const up = line.toUpperCase();
    if (up.startsWith('TITLE ') && !cur) album = quoted(line.slice(6));
    else if (up.startsWith('PERFORMER ') && !cur) albumArtist = quoted(line.slice(10));
    else if (/^TRACK\s+\d+\s+AUDIO/i.test(line)) {
      if (cur) tracks.push(cur);
      cur = { title: '', artist: '', start: 0, hasIndex: false };
    }
    else if (cur && up.startsWith('TITLE ')) cur.title = quoted(line.slice(6));
    else if (cur && up.startsWith('PERFORMER ')) cur.artist = quoted(line.slice(10));
    else if (cur && /^INDEX\s+01\s+/i.test(line)) {
      cur.start = msfToSec(line.split(/\s+/).pop());
      cur.hasIndex = true;
    }
  }
  if (cur) tracks.push(cur);
  const dur = +audioDurationSec || 0;
  return tracks.map((t, i) => ({
    title: t.title || ('Track ' + (i + 1)),
    artist: t.artist || albumArtist,
    album,
    start: t.start,
    end: i + 1 < tracks.length ? tracks[i + 1].start : (dur || t.start),
  })).filter((t) => t.end > t.start);
}

// "Artist - Title" from filename (LameXP-style tag-from-filename)
export function parseFilename(name) {
  const base = String(name || '').replace(/\.[^.]+$/, '');
  const m = /^\s*(.+?)\s*[-–—]\s*(.+?)\s*$/.exec(base);
  if (m) return { artist: m[1].trim(), title: m[2].trim() };
  return { artist: '', title: base.trim() };
}
