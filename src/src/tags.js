// FliC-FlaC 2.0 — keyless metadata providers (no signup, no API keys).
// MusicBrainz (metadata) + Cover Art Archive (artwork) + LRCLIB (synced lyrics).
// All three allow anonymous read-only lookups; MusicBrainz only asks for a
// descriptive User-Agent, which browsers send automatically.

async function fetchJson(url, ms = 12000) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), ms);
  try {
    const r = await fetch(url, { signal: ctl.signal, headers: { Accept: 'application/json' } });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return await r.json();
  } finally { clearTimeout(t); }
}

async function fetchBytes(url, ms = 15000) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), ms);
  try {
    const r = await fetch(url, { signal: ctl.signal });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const buf = new Uint8Array(await r.arrayBuffer());
    const mime = (r.headers.get('content-type') || '').split(';')[0] || 'image/jpeg';
    return { bytes: buf, mime };
  } finally { clearTimeout(t); }
}

// Search recordings: "artist - title" style query, Lucene syntax escaped.
export async function mbSearch(title, artist) {
  const esc = (s) => '"' + String(s || '').replace(/["\\]/g, ' ').trim() + '"';
  let q = '';
  if (title) q += 'recording:' + esc(title);
  if (artist) q += (q ? ' AND ' : '') + 'artist:' + esc(artist);
  if (!q) throw new Error('empty query');
  const url = 'https://musicbrainz.org/ws/2/recording/?query='
    + encodeURIComponent(q) + '&fmt=json&limit=8';
  const j = await fetchJson(url);
  return (j.recordings || []).map((r) => ({
    id: r.id,
    title: r.title,
    artist: (r['artist-credit'] || []).map((a) => a.name).join(', ') || (r.artist || ''),
    release: (r.releases && r.releases[0] && r.releases[0].title) || '',
    releaseId: (r.releases && r.releases[0] && r.releases[0].id) || '',
    date: ((r.releases && r.releases[0] && (r.releases[0].date || '')) || (r['first-release-date'] || '')).slice(0, 4),
    score: r.score,
  }));
}

// Front cover bytes for a MusicBrainz release id (via Cover Art Archive).
export async function coverArtBytes(releaseId) {
  if (!releaseId) throw new Error('no release id');
  const meta = await fetchJson('https://coverartarchive.org/release/' + releaseId);
  const imgs = meta.images || [];
  const front = imgs.find((i) => i.front) || imgs[0];
  if (!front) throw new Error('no artwork');
  const thumb = (front.thumbnails && (front.thumbnails.large || front.thumbnails.small)) || front.image;
  return await fetchBytes(thumb);
}

// Synced (or plain) lyrics from LRCLIB. Keyless.
export async function fetchLyrics(artist, title, album, durationSec) {
  const p = new URLSearchParams({ artist_name: artist || '', track_name: title || '' });
  if (album) p.set('album_name', album);
  if (durationSec) p.set('duration', String(Math.round(durationSec)));
  const j = await fetchJson('https://lrclib.net/api/get?' + p.toString());
  if (!j || (!j.syncedLyrics && !j.plainLyrics)) throw new Error('no lyrics found');
  return { synced: j.syncedLyrics || '', plain: j.plainLyrics || '', track: j.trackName, artist: j.artistName };
}

export function lrcFileName(base) {
  return String(base || 'lyrics').replace(/\.[^.]+$/, '') + '.lrc';
}
