// FliC-FlaC 2.0 — theme engine: 11 palettes, per-theme logo, per-theme
// output-format colors, and personalised wandering music sprites.
export const THEMES = [
  {
    id: 'midnight', name: 'Midnight Studio', desc: 'the classic · cyan/violet dark',
    palette: ['#0d1117', '#131a24', '#22d3ee', '#a78bfa', '#f472b6', '#4ade80'],
    vars: { '--bg': '#0d1117', '--bg2': '#131a24', '--panel': '#161e2a', '--panel2': '#1c2635', '--line': '#2a3648', '--txt': '#e8eef6', '--mut': '#93a1b5', '--acc': '#22d3ee' },
    formats: { FLAC: ['#a78bfa', '#7c3aed'], WAV: ['#60a5fa', '#2563eb'], MP3: ['#4ade80', '#16a34a'], OGG: ['#fb923c', '#ea580c'], APE: ['#f87171', '#dc2626'], M4A: ['#f472b6', '#db2777'], OPUS: ['#2dd4bf', '#0d9488'] },
    logo: { tile: '#0b111a', ring: '#22d3ee', bars: ['#f43f5e', '#fb923c', '#facc15', '#4ade80', '#22d3ee', '#a78bfa'] },
    sprites: { glyphs: ['♪', '♫', '𝄞', '𝅘𝅥', '𝅘𝅥𝅮', '♩'], color: '#22d3ee', count: 14 },
  },
  {
    id: 'neon', name: 'Neon Nights', desc: 'hot pink · electric cyan on black',
    palette: ['#05010d', '#1b0533', '#ff2fb3', '#00f0ff', '#b537f2', '#fffb00'],
    vars: { '--bg': '#070113', '--bg2': '#150430', '--panel': '#170a33', '--panel2': '#221052', '--line': '#4c1d95', '--txt': '#fdf4ff', '--mut': '#c4a4ec', '--acc': '#ff2fb3' },
    formats: { FLAC: ['#b537f2', '#6d28d9'], WAV: ['#00f0ff', '#0284c7'], MP3: ['#fffb00', '#a3a300'], OGG: ['#ff7a18', '#c2410c'], APE: ['#ff2f6d', '#9f1239'], M4A: ['#ff2fb3', '#a21caf'], OPUS: ['#5effc3', '#059669'] },
    logo: { tile: '#0d0218', ring: '#ff2fb3', bars: ['#ff2fb3', '#b537f2', '#00f0ff', '#5effc3', '#fffb00', '#ff7a18'] },
    sprites: { glyphs: ['♫', '🎵', '🎶', '𝄞', '🎹', '𝅘𝅥𝅯'], color: '#ff2fb3', count: 16 },
  },
  {
    id: 'sunset', name: 'Sunset Vinyl', desc: 'warm groove · ember orange vinyl',
    palette: ['#160b06', '#2b1408', '#fb923c', '#f43f5e', '#facc15', '#7c2d12'],
    vars: { '--bg': '#170c05', '--bg2': '#2c1507', '--panel': '#241109', '--panel2': '#3a1c0d', '--line': '#7c3a1d', '--txt': '#fff7ed', '--mut': '#d9a67c', '--acc': '#fb923c' },
    formats: { FLAC: ['#f472b6', '#9d174d'], WAV: ['#facc15', '#b45309'], MP3: ['#4ade80', '#166534'], OGG: ['#fb923c', '#c2410c'], APE: ['#ef4444', '#7f1d1d'], M4A: ['#fb7185', '#be123c'], OPUS: ['#2dd4bf', '#115e59'] },
    logo: { tile: '#1c0d04', ring: '#fb923c', bars: ['#facc15', '#fb923c', '#f43f5e', '#a855f7', '#38bdf8', '#4ade80'] },
    sprites: { glyphs: ['🎷', '🎺', '♪', '♫', '𝄢', '𝅗𝅥'], color: '#fb923c', count: 15 },
  },
  {
    id: 'ocean', name: 'Deep Ocean', desc: 'abyssal blues · bioluminescent teal',
    palette: ['#020d16', '#06283d', '#22d3ee', '#38bdf8', '#2dd4bf', '#a5f3fc'],
    vars: { '--bg': '#02101c', '--bg2': '#04263c', '--panel': '#062033', '--panel2': '#0a2f47', '--line': '#155e75', '--txt': '#ecfeff', '--mut': '#7fb3c8', '--acc': '#2dd4bf' },
    formats: { FLAC: ['#818cf8', '#4338ca'], WAV: ['#38bdf8', '#0369a1'], MP3: ['#2dd4bf', '#0f766e'], OGG: ['#fbbf24', '#92400e'], APE: ['#fb7185', '#9f1239'], M4A: ['#22d3ee', '#0e7490'], OPUS: ['#5eead4', '#0f766e'] },
    logo: { tile: '#031826', ring: '#2dd4bf', bars: ['#083344', '#0e7490', '#22d3ee', '#5eead4', '#a5f3fc', '#e0f2fe'] },
    sprites: { glyphs: ['𝄞', '𝄢', '♪', '♫', '𝅘𝅥', '〜'], color: '#2dd4bf', count: 14 },
  },
  {
    id: 'forest', name: 'Forest Jam', desc: 'mossy greens · firefly lime',
    palette: ['#071004', '#14210a', '#a3e635', '#4ade80', '#166534', '#fef08a'],
    vars: { '--bg': '#080f04', '--bg2': '#13220b', '--panel': '#0f1c0a', '--panel2': '#1a2f12', '--line': '#365314', '--txt': '#f7fee7', '--mut': '#a3b18a', '--acc': '#a3e635' },
    formats: { FLAC: ['#c084fc', '#7e22ce'], WAV: ['#7dd3fc', '#0369a1'], MP3: ['#a3e635', '#4d7c0f'], OGG: ['#fdba74', '#c2410c'], APE: ['#fca5a5', '#b91c1c'], M4A: ['#f9a8d4', '#be185d'], OPUS: ['#5eead4', '#0f766e'] },
    logo: { tile: '#0a1405', ring: '#a3e635', bars: ['#365314', '#65a30d', '#a3e635', '#fef08a', '#4ade80', '#2dd4bf'] },
    sprites: { glyphs: ['🎻', '🪕', '♪', '♫', '𝄞', '𝅘𝅥𝅮'], color: '#a3e635', count: 14 },
  },
  {
    id: 'candy', name: 'Candy Pop', desc: 'bubblegum · soda-shop brights',
    palette: ['#1d0a1e', '#3b0f3f', '#f472b6', '#22d3ee', '#facc15', '#a78bfa'],
    vars: { '--bg': '#200a24', '--bg2': '#3d1042', '--panel': '#2c0e31', '--panel2': '#451356', '--line': '#86198f', '--txt': '#fdf2f8', '--mut': '#d8a7d8', '--acc': '#f472b6' },
    formats: { FLAC: ['#c084fc', '#9333ea'], WAV: ['#67e8f9', '#0284c7'], MP3: ['#86efac', '#16a34a'], OGG: ['#fdba74', '#ea580c'], APE: ['#fda4af', '#e11d48'], M4A: ['#f472b6', '#db2777'], OPUS: ['#5eead4', '#0d9488'] },
    logo: { tile: '#2a0b2e', ring: '#f472b6', bars: ['#f472b6', '#fb923c', '#facc15', '#4ade80', '#22d3ee', '#c084fc'] },
    sprites: { glyphs: ['🎵', '🎶', '🍬', '♪', '♫', '𝄞'], color: '#f472b6', count: 18 },
  },
  {
    id: 'royal', name: 'Royal Gold', desc: 'midnight palace · brass and gold',
    palette: ['#0c0a06', '#1c1508', '#facc15', '#f59e0b', '#78350f', '#fef3c7'],
    vars: { '--bg': '#0d0a05', '--bg2': '#1e1607', '--panel': '#171106', '--panel2': '#2a1f0a', '--line': '#713f12', '--txt': '#fefce8', '--mut': '#c2a35f', '--acc': '#facc15' },
    formats: { FLAC: ['#e9d5ff', '#7c3aed'], WAV: ['#bae6fd', '#0369a1'], MP3: ['#facc15', '#a16207'], OGG: ['#fdba74', '#9a3412'], APE: ['#fca5a5', '#991b1b'], M4A: ['#fbcfe8', '#9d174d'], OPUS: ['#99f6e4', '#115e59'] },
    logo: { tile: '#120d04', ring: '#facc15', bars: ['#78350f', '#b45309', '#f59e0b', '#facc15', '#fef3c7', '#fffbeb'] },
    sprites: { glyphs: ['𝄞', '𝄢', '👑', '♪', '♫', '𝅘𝅥'], color: '#facc15', count: 13 },
  },
  {
    id: 'cyber', name: 'Cyber Grid', desc: 'terminal green · hazard yellow',
    palette: ['#030603', '#0a120a', '#4ade80', '#facc15', '#22d3ee', '#111827'],
    vars: { '--bg': '#020503', '--bg2': '#0a140b', '--panel': '#071007', '--panel2': '#0d1d10', '--line': '#14532d', '--txt': '#f0fdf4', '--mut': '#6ea87c', '--acc': '#4ade80' },
    formats: { FLAC: ['#4ade80', '#166534'], WAV: ['#22d3ee', '#155e75'], MP3: ['#facc15', '#854d0e'], OGG: ['#fb923c', '#7c2d12'], APE: ['#f87171', '#7f1d1d'], M4A: ['#e879f9', '#86198f'], OPUS: ['#a3e635', '#3f6212'] },
    logo: { tile: '#030a04', ring: '#4ade80', bars: ['#14532d', '#16a34a', '#4ade80', '#bbf7d0', '#facc15', '#22d3ee'] },
    sprites: { glyphs: ['♪', '♫', '⌁', '𝅘𝅥', '𝅘𝅥𝅮', '▲'], color: '#4ade80', count: 15 },
  },
  {
    id: 'sakura', name: 'Sakura Pastel', desc: 'light · cherry blossom spring',
    palette: ['#fff1f2', '#ffe4e6', '#ec4899', '#8b5cf6', '#0ea5e9', '#ffffff', '#581c3f'],
    vars: { '--bg': '#fdf2f5', '--bg2': '#fce7ee', '--panel': '#ffffff', '--panel2': '#fff7f9', '--line': '#f0b8cd', '--txt': '#4a1030', '--mut': '#a2637f', '--acc': '#ec4899' },
    formats: { FLAC: ['#c4b5fd', '#7c3aed'], WAV: ['#7dd3fc', '#0284c7'], MP3: ['#86efac', '#15803d'], OGG: ['#fdba74', '#c2410c'], APE: ['#fda4af', '#be123c'], M4A: ['#f9a8d4', '#db2777'], OPUS: ['#5eead4', '#0f766e'] },
    logo: { tile: '#fff0f4', ring: '#ec4899', bars: ['#f9a8d4', '#f472b6', '#ec4899', '#c084fc', '#7dd3fc', '#86efac'] },
    sprites: { glyphs: ['🌸', '♪', '♫', '𝄞', '🎵', '𝅘𝅥𝅯'], color: '#ec4899', count: 16 },
  },
  {
    id: 'lava', name: 'Lava Flow', desc: 'magma chamber · ember and ash',
    palette: ['#0d0303', '#230707', '#ef4444', '#f97316', '#facc15', '#450a0a'],
    vars: { '--bg': '#0e0303', '--bg2': '#250808', '--panel': '#180505', '--panel2': '#2c0a0a', '--line': '#7f1d1d', '--txt': '#fef2f2', '--mut': '#c98d8d', '--acc': '#f97316' },
    formats: { FLAC: ['#f0abfc', '#a21caf'], WAV: ['#fcd34d', '#b45309'], MP3: ['#f97316', '#c2410c'], OGG: ['#fdba74', '#9a3412'], APE: ['#ef4444', '#991b1b'], M4A: ['#fb7185', '#9f1239'], OPUS: ['#fca5a5', '#7f1d1d'] },
    logo: { tile: '#160404', ring: '#f97316', bars: ['#450a0a', '#b91c1c', '#ef4444', '#f97316', '#fdba74', '#facc15'] },
    sprites: { glyphs: ['🔥', '♪', '♫', '𝄞', '🥁', '𝅘𝅥𝅮'], color: '#f97316', count: 15 },
  },
  {
    id: 'arctic', name: 'Arctic Frost', desc: 'light · glacier blue ice',
    palette: ['#f0f9ff', '#e0f2fe', '#0284c7', '#22d3ee', '#6366f1', '#ffffff', '#0c2f44'],
    vars: { '--bg': '#eef6fc', '--bg2': '#dceefb', '--panel': '#ffffff', '--panel2': '#f2f9fe', '--line': '#a9cfe6', '--txt': '#0b2a3f', '--mut': '#5d84a0', '--acc': '#0284c7' },
    formats: { FLAC: ['#a5b4fc', '#4338ca'], WAV: ['#38bdf8', '#0369a1'], MP3: ['#6ee7b7', '#047857'], OGG: ['#fcd34d', '#b45309'], APE: ['#fda4af', '#be123c'], M4A: ['#f0abfc', '#a21caf'], OPUS: ['#5eead4', '#0e7490'] },
    logo: { tile: '#e6f4fd', ring: '#0284c7', bars: ['#bae6fd', '#7dd3fc', '#38bdf8', '#0284c7', '#6366f1', '#a5b4fc'] },
    sprites: { glyphs: ['❄', '♪', '♫', '𝄞', '⛄', '𝅘𝅥'], color: '#0284c7', count: 16 },
  },
];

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
