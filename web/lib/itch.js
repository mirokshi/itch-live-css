// The owner's games from itch's API (https://api.itch.io/profile/games): id, views, downloads and
// publish date of every published game the key's account manages. Ported from the private repo's
// custom-css/lib/itch.js.
// · The key lives in the ITCH_API_KEY env var (Vercel → Settings → Environment Variables), never in
//   code. Only the config named in ITCH_OWNER_ID gets the data: views and downloads are the owner's
//   private stats, not for anyone else's CSS.
// · No key, or itch fails or is slow: the last list it had (or none); the cards show the foil only.
// · Kept in memory for 1 h. Past the hour, visitors still get the last list at once and itch is asked
//   in the background, so the API stays off their path (every @import blocks painting until it
//   answers). Only an empty cache, or a list 3 h old (a background refresh that never finished), waits,
//   for at most 1.5 s. After a failure it doesn't retry for 5 min.
// · keep: optional { read, write } of a shared copy (the web passes Upstash), so a cold instance starts
//   from it instead of asking itch. The service template passes nothing.

const API = 'https://api.itch.io/profile/games';
const TTL = 60 * 60 * 1000;
const RETRY = 5 * 60 * 1000;
const TIMEOUT = 1500;
const BACKGROUND_TIMEOUT = 5000;

let cache = { until: 0, at: 0, games: [] };
let pending = null;
let started = false; // the shared copy has been read

export async function ownerGames(keep = {}) {
  const key = process.env.ITCH_API_KEY;
  if (!key) return cache.games;
  if (!started && keep.read) {
    started = true;
    try {
      const kept = await keep.read();
      if (Array.isArray(kept?.games) && kept.at > cache.at) cache = { until: kept.at + TTL, at: kept.at, games: kept.games };
    } catch (err) {
      console.error('itch cache:', err.message);
    }
  }
  if (Date.now() < cache.until) return cache.games;
  const usable = cache.games.length && Date.now() - cache.at < 3 * TTL;
  pending ??= refresh(key, keep.write, usable ? BACKGROUND_TIMEOUT : TIMEOUT).finally(() => (pending = null));
  return usable ? cache.games : pending;
}

async function refresh(key, write, timeout) {
  try {
    const res = await fetch(API, { headers: { Authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(timeout) });
    const body = await res.json();
    if (!res.ok || !Array.isArray(body.games)) throw new Error(`HTTP ${res.status} ${body.errors ?? ''}`);
    const games = body.games
      .filter((g) => g.published)
      .map((g) => ({
        id: g.id,
        views: g.views_count ?? 0,
        downloads: g.downloads_count ?? 0,
        published: Date.parse(g.published_at),
      }));
    const at = Date.now();
    cache = { until: at + TTL, at, games };
    await write?.({ at, games });
  } catch (err) {
    console.error('itch API:', err.message); // the key is in the header, never in the message
    cache.until = Date.now() + RETRY;
  }
  return cache.games;
}
