const LRCLIB_BASE = 'https://lrclib.net/api';
const CACHE_TTL_MS = 60 * 60 * 1000;
const lyricsCache = new Map();

function cleanTrackTitle(raw = '') {
  return String(raw)
    .replace(/\[.*?\]|\(.*?\)/g, ' ')
    .replace(/\|.*$/g, ' ')
    .replace(/\b(full\s*song|official\s*(music\s*)?video|audio|lyrical|lyrics|hd|4k|video\s*song|bonus\s*track)\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function parseSyncedLrc(lrcText = '') {
  if (!lrcText || typeof lrcText !== 'string') return [];
  const lines = [];
  const regex = /^\[(\d{1,2}):(\d{2})(?:\.(\d{1,3}))?\]\s*(.*)$/;
  for (const rawLine of lrcText.split(/\r?\n/)) {
    const match = regex.exec(rawLine.trim());
    if (!match) continue;
    const mins = Number(match[1]);
    const secs = Number(match[2]);
    const msPart = match[3] ? Number(match[3].padEnd(3, '0')) : 0;
    const time = mins * 60 + secs + msPart / 1000;
    const text = match[4].trim();
    if (text) {
      lines.push({ time, text });
    }
  }
  return lines;
}

export async function fetchLyrics({ title = '', artist = '' } = {}) {
  const cleanedTitle = cleanTrackTitle(title);
  const cleanedArtist = cleanTrackTitle(artist);
  if (!cleanedTitle) {
    return { synced: [], plain: '', found: false };
  }

  const cacheKey = `${cleanedTitle.toLowerCase()}::${cleanedArtist.toLowerCase()}`;
  const cached = lyricsCache.get(cacheKey);
  if (cached && Date.now() < cached.expiresAt) {
    return cached.value;
  }

  try {
    const q = [cleanedTitle, cleanedArtist].filter(Boolean).join(' ');
    const params = new URLSearchParams({ q });
    const res = await fetch(`${LRCLIB_BASE}/search?${params.toString()}`, {
      headers: {
        Accept: 'application/json',
        'User-Agent': 'TOGETHER-Music/1.0',
      },
      signal: AbortSignal.timeout(6000),
    });

    if (!res.ok) {
      return { synced: [], plain: '', found: false };
    }

    const items = await res.json();
    if (!Array.isArray(items) || items.length === 0) {
      const empty = { synced: [], plain: '', found: false };
      lyricsCache.set(cacheKey, { value: empty, expiresAt: Date.now() + 15 * 60 * 1000 });
      return empty;
    }

    const best = items.find((i) => i.syncedLyrics) || items.find((i) => i.plainLyrics) || items[0];
    const synced = parseSyncedLrc(best.syncedLyrics || '');
    const plain = best.plainLyrics || '';
    const result = {
      found: Boolean(synced.length > 0 || plain),
      synced,
      plain,
      trackName: best.trackName || cleanedTitle,
      artistName: best.artistName || cleanedArtist,
    };

    if (lyricsCache.size > 200) {
      const oldest = lyricsCache.keys().next().value;
      lyricsCache.delete(oldest);
    }
    lyricsCache.set(cacheKey, { value: result, expiresAt: Date.now() + CACHE_TTL_MS });
    return result;
  } catch {
    return { synced: [], plain: '', found: false };
  }
}

const translationCache = new Map();

export async function translateLines(lines = [], targetLang = 'en') {
  const cleanLang = String(targetLang || 'en').trim().toLowerCase().slice(0, 10);
  const nonEmpty = (Array.isArray(lines) ? lines : [])
    .map((l) => String(l || '').trim())
    .slice(0, 120);
  if (!nonEmpty.length || !cleanLang || cleanLang === 'original') {
    return nonEmpty;
  }

  const joined = nonEmpty.join('\n');
  const cacheKey = `${cleanLang}::${joined}`;
  const cached = translationCache.get(cacheKey);
  if (cached && Date.now() < cached.expiresAt) {
    return cached.value;
  }

  try {
    const params = new URLSearchParams({
      client: 'gtx',
      sl: 'auto',
      tl: cleanLang,
      dt: 't',
      q: joined,
    });
    const res = await fetch(`https://translate.googleapis.com/translate_a/single?${params.toString()}`, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(7000),
    });
    if (!res.ok) return nonEmpty;
    const data = await res.json();
    const translatedText = Array.isArray(data?.[0])
      ? data[0].map((seg) => seg?.[0] || '').join('')
      : '';
    if (!translatedText) return nonEmpty;

    const split = translatedText.split(/\r?\n/);
    const result = nonEmpty.map((orig, idx) => (split[idx] ? split[idx].trim() : orig));
    if (translationCache.size > 150) {
      const oldest = translationCache.keys().next().value;
      translationCache.delete(oldest);
    }
    translationCache.set(cacheKey, { value: result, expiresAt: Date.now() + CACHE_TTL_MS });
    return result;
  } catch {
    return nonEmpty;
  }
}
