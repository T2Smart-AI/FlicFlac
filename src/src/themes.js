// FliC-FlaC 2.0 — theme engine: 11 palettes, per-theme logo, per-theme
// output-format colors, and personalised wandering music sprites.
// --- colour helpers: keep palettes soft and readable on every theme --------
function rgbOf(hex) {
  let h = String(hex).replace('#', '');
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  return [parseInt(h.slice(0, 2), 16) || 0, parseInt(h.slice(2, 4), 16) || 0, parseInt(h.slice(4, 6), 16) || 0];
}
function hexOf(r, g, b) {
  const c = (v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
  return '#' + c(r) + c(g) + c(b);
}
function mix(a, b, p) {
  const A = rgbOf(a), B = rgbOf(b);
  return hexOf(A[0] + (B[0] - A[0]) * p, A[1] + (B[1] - A[1]) * p, A[2] + (B[2] - A[2]) * p);
}
function luma(hex) {
  const [r, g, b] = rgbOf(hex).map((v) => {
    v /= 255;
    return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function isLight(t) { return luma(t.vars['--bg']) > 0.4; }

// Extra control-surface colours, derived from each palette so light and dark
// themes both keep readable text on buttons, fields and menus.
function extraVars(t) {
  const v = t.vars;
  const light = isLight(t);
  const acc = v['--acc'];
  return {
    '--field': light ? v['--panel'] : mix(v['--panel'], '#ffffff', 0.05),
    '--field2': light ? mix(v['--panel2'], v['--bg'], 0.45) : mix(v['--bg'], '#000000', 0.22),
    '--hover': light ? mix(v['--panel'], v['--line'], 0.16) : mix(v['--panel'], '#ffffff', 0.09),
    '--acc2': light ? mix(acc, '#000000', 0.12) : mix(acc, '#ffffff', 0.24),
    '--onAcc': luma(acc) > 0.2 ? '#0b1520' : '#ffffff',
    '--ok': light ? '#2f7d4f' : '#8fcaa4',
    '--err': light ? '#a63b3b' : '#e0a3a3',
    '--barTxt': light ? '#182430' : '#eef5fb',
    '--rainbow': light
      ? 'linear-gradient(90deg,#f2b3bd,#f4c9ae,#f0dfad,#c3e0be,#b6dbe3,#c9c3e8,#f2b3bd)'
      : 'linear-gradient(90deg,#8d666d,#907264,#8c8560,#6b846e,#617f86,#726f8a,#8d666d)',
  };
}

export const THEMES = [
  {
    id: 'midnight', name: 'Midnight Studio', desc: 'the classic · steel blue night',
    palette: ['#0f1620', '#161e2c', '#8fb0d8', '#a78bfa', '#f472b6', '#4ade80'],
    vars: { '--bg': '#0f1620', '--bg2': '#161e2c', '--panel': '#1a2531', '--panel2': '#202d3c', '--line': '#2f3f52', '--txt': '#e4ecf5', '--mut': '#95a5b8', '--acc': '#8fb0d8' },
    formats: { FLAC: ['#a78bfa', '#7c3aed'], WAV: ['#60a5fa', '#2563eb'], MP3: ['#4ade80', '#16a34a'], OGG: ['#fb923c', '#ea580c'], APE: ['#f87171', '#dc2626'], M4A: ['#f472b6', '#db2777'], OPUS: ['#2dd4bf', '#0d9488'] },
    logo: { tile: '#0b111a', ring: '#22d3ee', bars: ['#f43f5e', '#fb923c', '#facc15', '#4ade80', '#22d3ee', '#a78bfa'] },
    sprites: { glyphs: ['♪', '♫', '𝄞', '𝅘𝅥', '𝅘𝅥𝅮', '♩'], color: '#22d3ee', count: 14 },
  },
  {
    id: 'neon', name: 'Neon Nights', desc: 'black velvet · magenta glow',
    palette: ['#07050c', '#140b1d', '#d07ab8', '#00f0ff', '#b537f2', '#fffb00'],
    vars: { '--bg': '#07050c', '--bg2': '#120a1a', '--panel': '#170e21', '--panel2': '#1e1329', '--line': '#33244a', '--txt': '#f0e9f7', '--mut': '#b3a3c6', '--acc': '#d07ab8' },
    formats: { FLAC: ['#b537f2', '#6d28d9'], WAV: ['#00f0ff', '#0284c7'], MP3: ['#fffb00', '#a3a300'], OGG: ['#ff7a18', '#c2410c'], APE: ['#ff2f6d', '#9f1239'], M4A: ['#ff2fb3', '#a21caf'], OPUS: ['#5effc3', '#059669'] },
    logo: { tile: '#0d0218', ring: '#ff2fb3', bars: ['#ff2fb3', '#b537f2', '#00f0ff', '#5effc3', '#fffb00', '#ff7a18'] },
    sprites: { glyphs: ['♫', '🎵', '🎶', '𝄞', '🎹', '𝅘𝅥𝅯'], color: '#ff2fb3', count: 16 },
  },
  {
    id: 'sunset', name: 'Sunset Vinyl', desc: 'warm groove · copper and tan',
    palette: ['#1b1510', '#251d16', '#d9a45f', '#f43f5e', '#facc15', '#7c2d12'],
    vars: { '--bg': '#1b1510', '--bg2': '#251d16', '--panel': '#2b231b', '--panel2': '#342a21', '--line': '#4a3a2c', '--txt': '#f5ede4', '--mut': '#c8ac95', '--acc': '#d9a45f' },
    formats: { FLAC: ['#f472b6', '#9d174d'], WAV: ['#facc15', '#b45309'], MP3: ['#4ade80', '#166534'], OGG: ['#fb923c', '#c2410c'], APE: ['#ef4444', '#7f1d1d'], M4A: ['#fb7185', '#be123c'], OPUS: ['#2dd4bf', '#115e59'] },
    logo: { tile: '#1c0d04', ring: '#fb923c', bars: ['#facc15', '#fb923c', '#f43f5e', '#a855f7', '#38bdf8', '#4ade80'] },
    sprites: { glyphs: ['🎷', '🎺', '♪', '♫', '𝄢', '𝅗𝅥'], color: '#fb923c', count: 15 },
  },
  {
    id: 'ocean', name: 'Deep Ocean', desc: 'deep water · teal and sea glass',
    palette: ['#06181a', '#0b2425', '#5fbda6', '#38bdf8', '#2dd4bf', '#a5f3fc'],
    vars: { '--bg': '#06181a', '--bg2': '#0b2425', '--panel': '#0f2c2d', '--panel2': '#143739', '--line': '#214e4f', '--txt': '#e0f2ef', '--mut': '#8fb2ac', '--acc': '#5fbda6' },
    formats: { FLAC: ['#818cf8', '#4338ca'], WAV: ['#38bdf8', '#0369a1'], MP3: ['#2dd4bf', '#0f766e'], OGG: ['#fbbf24', '#92400e'], APE: ['#fb7185', '#9f1239'], M4A: ['#22d3ee', '#0e7490'], OPUS: ['#5eead4', '#0f766e'] },
    logo: { tile: '#031826', ring: '#2dd4bf', bars: ['#083344', '#0e7490', '#22d3ee', '#5eead4', '#a5f3fc', '#e0f2fe'] },
    sprites: { glyphs: ['𝄞', '𝄢', '♪', '♫', '𝅘𝅥', '〜'], color: '#2dd4bf', count: 14 },
  },
  {
    id: 'forest', name: 'Forest Jam', desc: 'mossy greens · olive grove',
    palette: ['#141a10', '#1a2216', '#a9bd78', '#4ade80', '#166534', '#fef08a'],
    vars: { '--bg': '#141a10', '--bg2': '#1a2216', '--panel': '#1e2719', '--panel2': '#253020', '--line': '#3a4a2c', '--txt': '#e9eedd', '--mut': '#a8b394', '--acc': '#a9bd78' },
    formats: { FLAC: ['#c084fc', '#7e22ce'], WAV: ['#7dd3fc', '#0369a1'], MP3: ['#a3e635', '#4d7c0f'], OGG: ['#fdba74', '#c2410c'], APE: ['#fca5a5', '#b91c1c'], M4A: ['#f9a8d4', '#be185d'], OPUS: ['#5eead4', '#0f766e'] },
    logo: { tile: '#0a1405', ring: '#a3e635', bars: ['#365314', '#65a30d', '#a3e635', '#fef08a', '#4ade80', '#2dd4bf'] },
    sprites: { glyphs: ['🎻', '🪕', '♪', '♫', '𝄞', '𝅘𝅥𝅮'], color: '#a3e635', count: 14 },
  },
  {
    id: 'candy', name: 'Candy Pop', desc: 'light · lilac sweets',
    palette: ['#f8f3ff', '#f0e8ff', '#7c3aed', '#22d3ee', '#facc15', '#a78bfa'],
    vars: { '--bg': '#f8f3ff', '--bg2': '#f0e8ff', '--panel': '#ffffff', '--panel2': '#faf6ff', '--line': '#cbb4ea', '--txt': '#2f1c4a', '--mut': '#6a4f8f', '--acc': '#7c3aed' },
    formats: { FLAC: ['#b9a4f0', '#6d3fc0'], WAV: ['#9fc9f0', '#3f6fb0'], MP3: ['#a8d9b0', '#3f8a52'], OGG: ['#f0c79a', '#b0702a'], APE: ['#f0a9b8', '#a83f55'], M4A: ['#f0a9d8', '#b03f8a'], OPUS: ['#9fe0d4', '#3f8f80'] },
    logo: { tile: '#f4edff', ring: '#7c3aed', bars: ['#c4b5fd', '#a78bfa', '#8b5cf6', '#7c3aed', '#d8b4fe', '#f0abfc'] },
    sprites: { glyphs: ['🎵', '🎶', '🍬', '♪', '♫', '𝄞'], color: '#7c3aed', count: 18 },
  },
  {
    id: 'royal', name: 'Royal Gold', desc: 'light · parchment and gold',
    palette: ['#faf5e8', '#f4ecd8', '#8a6a2f', '#f59e0b', '#78350f', '#fef3c7'],
    vars: { '--bg': '#faf5e8', '--bg2': '#f4ecd8', '--panel': '#fffdf7', '--panel2': '#fbf7ec', '--line': '#d9c9a4', '--txt': '#33270f', '--mut': '#6f5c38', '--acc': '#8a6a2f' },
    formats: { FLAC: ['#c9a96a', '#8a6a2f'], WAV: ['#a9b8c9', '#5c7385'], MP3: ['#b9c98f', '#6f8446'], OGG: ['#d9a45f', '#9a6a24'], APE: ['#c98a8a', '#8f3f3f'], M4A: ['#d8b0b0', '#a06060'], OPUS: ['#9dc9bd', '#4f7a70'] },
    logo: { tile: '#f8f2e2', ring: '#8a6a2f', bars: ['#d9c9a4', '#c9a96a', '#b08a3c', '#8a6a2f', '#6f5220', '#efe1bd'] },
    sprites: { glyphs: ['𝄞', '𝄢', '👑', '♪', '♫', '𝅘𝅥'], color: '#8a6a2f', count: 13 },
  },
  {
    id: 'cyber', name: 'Cyber Grid', desc: 'black terminal · amber phosphor',
    palette: ['#0b0906', '#14100a', '#c9a227', '#facc15', '#22d3ee', '#111827'],
    vars: { '--bg': '#0b0906', '--bg2': '#14100a', '--panel': '#19140c', '--panel2': '#201a10', '--line': '#3b2f18', '--txt': '#f4ecd8', '--mut': '#b5a077', '--acc': '#c9a227' },
    formats: { FLAC: ['#c9a227', '#92700f'], WAV: ['#d8b45a', '#a07a1a'], MP3: ['#e3c565', '#a8862a'], OGG: ['#d9a45f', '#9a6a24'], APE: ['#cf9270', '#8f4f2c'], M4A: ['#e0b8a0', '#a86f52'], OPUS: ['#cbbf86', '#7f7540'] },
    logo: { tile: '#0a0703', ring: '#c9a227', bars: ['#4a3a12', '#7a6018', '#a8862a', '#c9a227', '#e3c565', '#f4e3ad'] },
    sprites: { glyphs: ['♪', '♫', '⌁', '𝅘𝅥', '𝅘𝅥𝅮', '▲'], color: '#c9a227', count: 15 },
  },
  {
    id: 'sakura', name: 'Sakura Pastel', desc: 'light · blush and cherry red',
    palette: ['#fff1f2', '#ffe4e6', '#ec4899', '#8b5cf6', '#0ea5e9', '#ffffff', '#581c3f'],
    vars: { '--bg': '#fdf4f6', '--bg2': '#fbe9ee', '--panel': '#ffffff', '--panel2': '#fff7f9', '--line': '#e5a8bf', '--txt': '#3b0d24', '--mut': '#7a4258', '--acc': '#bf2358' },
    formats: { FLAC: ['#c4b5fd', '#7c3aed'], WAV: ['#7dd3fc', '#0284c7'], MP3: ['#86efac', '#15803d'], OGG: ['#fdba74', '#c2410c'], APE: ['#fda4af', '#be123c'], M4A: ['#f9a8d4', '#db2777'], OPUS: ['#5eead4', '#0f766e'] },
    logo: { tile: '#fff0f4', ring: '#ec4899', bars: ['#f9a8d4', '#f472b6', '#ec4899', '#c084fc', '#7dd3fc', '#86efac'] },
    sprites: { glyphs: ['🌸', '♪', '♫', '𝄞', '🎵', '𝅘𝅥𝅯'], color: '#ec4899', count: 16 },
  },
  {
    id: 'lava', name: 'Lava Flow', desc: 'red heat · charcoal and ember',
    palette: ['#140808', '#1e0d0b', '#c96b4e', '#f97316', '#facc15', '#450a0a'],
    vars: { '--bg': '#140808', '--bg2': '#1e0d0b', '--panel': '#24110f', '--panel2': '#2c1815', '--line': '#482622', '--txt': '#f5e7e3', '--mut': '#c69b93', '--acc': '#c96b4e' },
    formats: { FLAC: ['#f0abfc', '#a21caf'], WAV: ['#fcd34d', '#b45309'], MP3: ['#f97316', '#c2410c'], OGG: ['#fdba74', '#9a3412'], APE: ['#ef4444', '#991b1b'], M4A: ['#fb7185', '#9f1239'], OPUS: ['#fca5a5', '#7f1d1d'] },
    logo: { tile: '#160404', ring: '#f97316', bars: ['#450a0a', '#b91c1c', '#ef4444', '#f97316', '#fdba74', '#facc15'] },
    sprites: { glyphs: ['🔥', '♪', '♫', '𝄞', '🥁', '𝅘𝅥𝅮'], color: '#f97316', count: 15 },
  },
  {
    id: 'arctic', name: 'Arctic Frost', desc: 'light · glacier ice blue',
    palette: ['#f0f9ff', '#e0f2fe', '#0284c7', '#22d3ee', '#6366f1', '#ffffff', '#0c2f44'],
    vars: { '--bg': '#f2f8fd', '--bg2': '#e3f0fb', '--panel': '#ffffff', '--panel2': '#f4fafe', '--line': '#a4c8de', '--txt': '#06263a', '--mut': '#42637c', '--acc': '#0b6c8f' },
    formats: { FLAC: ['#a5b4fc', '#4338ca'], WAV: ['#38bdf8', '#0369a1'], MP3: ['#6ee7b7', '#047857'], OGG: ['#fcd34d', '#b45309'], APE: ['#fda4af', '#be123c'], M4A: ['#f0abfc', '#a21caf'], OPUS: ['#5eead4', '#0e7490'] },
    logo: { tile: '#e6f4fd', ring: '#0284c7', bars: ['#bae6fd', '#7dd3fc', '#38bdf8', '#0284c7', '#6366f1', '#a5b4fc'] },
    sprites: { glyphs: ['❄', '♪', '♫', '𝄞', '⛄', '𝅘𝅥'], color: '#0284c7', count: 16 },
  },
];

// Soften the vivid dark-theme accents: mix every format, logo and sprite colour
// towards a neutral grey so the palette is calmer on the eye.
const NEUTRAL = '#9aa4b0';
for (const t of THEMES) {
  if (!isLight(t)) {
    t.formats = Object.fromEntries(Object.entries(t.formats).map(([k, v]) => [
      k, [mix(v[0], NEUTRAL, 0.3), mix(v[1], NEUTRAL, 0.22)],
    ]));
    t.logo.ring = mix(t.logo.ring, NEUTRAL, 0.2);
    t.logo.bars = t.logo.bars.map((c) => mix(c, NEUTRAL, 0.28));
    t.sprites.color = mix(t.sprites.color, NEUTRAL, 0.3);
  }
  t.palette = [t.vars['--bg'], t.vars['--bg2'], t.vars['--acc'], t.formats.FLAC[0], t.formats.WAV[0], t.formats.MP3[0]];
}

export function themeById(id) {
  return THEMES.find((t) => t.id === id) || THEMES[0];
}

// Live format colors (coherent with the active theme).
let liveFormats = THEMES[0].formats;
export function currentFmt(f) {
  const c = liveFormats[f] || liveFormats.MP3;
  return { c1: c[0], c2: c[1] };
}

export function logoSVG(t) {
  const bars = t.logo.bars;
  const ys = [17, 13, 9, 12, 14, 16];
  const hs = [0, 8, 16, 10, 6, 2];
  let lines = '';
  for (let i = 0; i < 6; i++) {
    const x = 8 + i * 4;
    lines += '<line x1="' + x + '" y1="' + ys[i] + '" x2="' + x + '" y2="' + (ys[i] + hs[i]) + '" stroke="' + bars[i % bars.length] + '"/>';
  }
  return '<svg width="34" height="34" viewBox="0 0 34 34" aria-hidden="true"><rect x="1" y="1" width="32" height="32" rx="9" fill="' + t.logo.tile + '" stroke="' + t.logo.ring + '" stroke-width="1.5"/><g stroke-linecap="round" stroke-width="2.4">' + lines + '</g></svg>';
}

export function applyTheme(id) {
  const t = themeById(id);
  const root = document.documentElement;
  root.dataset.theme = t.id;
  for (const k of Object.keys(t.vars)) root.style.setProperty(k, t.vars[k]);
  const extra = extraVars(t);
  for (const k of Object.keys(extra)) root.style.setProperty(k, extra[k]);
  const F = { FLAC: ['--flac1', '--flac2'], WAV: ['--wav1', '--wav2'], MP3: ['--mp31', '--mp32'], OGG: ['--ogg1', '--ogg2'], APE: ['--ape1', '--ape2'], M4A: ['--m4a1', '--m4a2'], OPUS: ['--opus1', '--opus2'] };
  for (const f of Object.keys(F)) {
    const c = t.formats[f];
    root.style.setProperty(F[f][0], c[0]);
    root.style.setProperty(F[f][1], c[1]);
  }
  liveFormats = t.formats;
  // logo
  const mark = document.querySelector('#logoMark');
  if (mark) mark.innerHTML = logoSVG(t);
  spawnSprites(t);
  return t;
}

export function spawnSprites(t) {
  let ctn = document.querySelector('#spritesEl');
  if (!ctn) return;
  ctn.innerHTML = '';
  const n = t.sprites.count || 14;
  for (let i = 0; i < n; i++) {
    const sp = document.createElement('span');
    sp.className = 'sp';
    sp.style.left = (Math.random() * 100).toFixed(2) + 'vw';
    const rise = 22 + Math.random() * 26;
    sp.style.animationDuration = rise.toFixed(1) + 's';
    sp.style.animationDelay = (-Math.random() * rise).toFixed(1) + 's';
    const inner = document.createElement('i');
    inner.textContent = t.sprites.glyphs[i % t.sprites.glyphs.length];
    inner.style.color = t.sprites.color;
    inner.style.fontSize = (12 + Math.random() * 16).toFixed(0) + 'px';
    inner.style.opacity = (0.1 + Math.random() * 0.16).toFixed(2);
    inner.style.animationDuration = (2.4 + Math.random() * 3).toFixed(1) + 's';
    inner.style.animationDelay = (-Math.random() * 4).toFixed(1) + 's';
    sp.appendChild(inner);
    ctn.appendChild(sp);
  }
}
