import { MusicProvider } from './MusicProvider.js';
import { isDbConnected } from '../config/db.js';
import { TrackModel } from '../models/Track.js';

const YT_API_BASE = 'https://www.googleapis.com/youtube/v3';
const REQUEST_TIMEOUT_MS = 8000;
const CACHE_TTL_MS = 2 * 60 * 60 * 1000; // 2 hours to conserve YouTube daily quota
const MAX_CACHE_ENTRIES = 200;

function decodeHtmlEntities(str = '') {
  return String(str)
    .replace(/&amp;/g, '&')
    .replace(/&#39;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>');
}

export function extractYouTubeVideoId(input = '') {
  const trimmed = String(input).trim();
  if (!trimmed) return null;
  if (/^[a-zA-Z0-9_-]{11}$/.test(trimmed)) return trimmed;
  try {
    const url = new URL(trimmed);
    const host = url.hostname.replace(/^www\./, '');
    if (host === 'youtu.be') {
      const id = url.pathname.slice(1).split('/')[0];
      return /^[a-zA-Z0-9_-]{11}$/.test(id) ? id : null;
    }
    if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'music.youtube.com') {
      const v = url.searchParams.get('v');
      if (v && /^[a-zA-Z0-9_-]{11}$/.test(v)) return v;
      const parts = url.pathname.split('/').filter(Boolean);
      if ((parts[0] === 'shorts' || parts[0] === 'embed') && /^[a-zA-Z0-9_-]{11}$/.test(parts[1] || '')) {
        return parts[1];
      }
    }
  } catch {
    // not a URL
  }
  return null;
}

function parseIsoDuration(iso) {
  if (!iso || typeof iso !== 'string') return 0;
  const match = /^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/.exec(iso);
  if (!match) return 0;
  const h = Number(match[1] || 0);
  const m = Number(match[2] || 0);
  const s = Number(match[3] || 0);
  return h * 3600 + m * 60 + s;
}

function cleanChannelTitle(name = '') {
  return name.replace(/\s*-\s*Topic$/i, '').trim() || 'Unknown Artist';
}

/**
 * Official YouTube Data API v3 Provider.
 * Requires YOUTUBE_API_KEY in server/.env.
 */
export class YouTubeProvider extends MusicProvider {
  constructor() {
    super('youtube');
    this.cache = new Map();
    this.inFlight = new Map();
    this.lastHealthy = true;
    this.cooldownUntil = 0;
    this.needsProbe = true;
    this.probePromise = null;
  }

  getApiKey() {
    return (process.env.YOUTUBE_API_KEY || '').trim();
  }

  isConfigured() {
    return Boolean(this.getApiKey());
  }

  isAvailableNow() {
    return this.isConfigured() && Date.now() >= this.cooldownUntil;
  }

  getStatus() {
    const configured = this.isConfigured();
    const inCooldown = configured && Date.now() < this.cooldownUntil;
    return {
      provider: 'youtube',
      available: configured && this.lastHealthy && !inCooldown,
      playbackAllowed: configured,
      reason: !configured
        ? 'YOUTUBE_API_KEY not set in server/.env.'
        : inCooldown
          ? 'YouTube daily quota reached — automatically switched to Audius/built-in catalog.'
          : this.lastHealthy
            ? 'Connected to official YouTube Data API v3 (latest Hindi, Punjabi, Bhojpuri & global tracks).'
            : 'YouTube Data API temporarily unavailable — automatically using fallback provider.',
    };
  }

  _getCached(key) {
    const entry = this.cache.get(key);
    if (!entry) return null;
    if (Date.now() > entry.expiresAt) {
      this.cache.delete(key);
      return null;
    }
    return entry.value;
  }

  _setCached(key, value) {
    if (this.cache.size >= MAX_CACHE_ENTRIES) {
      const oldest = this.cache.keys().next().value;
      this.cache.delete(oldest);
    }
    this.cache.set(key, { value, expiresAt: Date.now() + CACHE_TTL_MS });
  }

  async _fetchJson(path) {
    const apiKey = this.getApiKey();
    if (!apiKey) throw new Error('YOUTUBE_API_KEY is not configured');
    if (Date.now() < this.cooldownUntil) {
      throw new Error('YouTube API in quota cooldown');
    }

    const sep = path.includes('?') ? '&' : '?';
    const url = `${YT_API_BASE}${path}${sep}key=${encodeURIComponent(apiKey)}`;
    const cached = this._getCached(url);
    if (cached) return cached;

    // Wait for single startup/post-cooldown probe so a burst of requests doesn't spam 429s
    if (this.probePromise) {
      await this.probePromise.catch(() => {});
      if (Date.now() < this.cooldownUntil) {
        throw new Error('YouTube API in quota cooldown');
      }
    }

    if (this.inFlight.has(url)) {
      return this.inFlight.get(url);
    }

    const isProbe = this.needsProbe;
    const reqPromise = (async () => {
      try {
        const res = await fetch(url, {
          method: 'GET',
          headers: { Accept: 'application/json' },
          signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
        });
        if (!res.ok) {
          const errBody = await res.text().catch(() => '');
          if (res.status === 403 || res.status === 429) {
            this.cooldownUntil = Date.now() + 60 * 60 * 1000;
            this.needsProbe = true;
          }
          throw new Error(`YouTube API HTTP ${res.status}${errBody ? `: ${errBody.slice(0, 120)}` : ''}`);
        }
        const json = await res.json();
        this.lastHealthy = true;
        this.cooldownUntil = 0;
        this.needsProbe = false;
        this._setCached(url, json);
        return json;
      } catch (err) {
        this.lastHealthy = false;
        throw err;
      } finally {
        this.inFlight.delete(url);
        if (isProbe) {
          this.probePromise = null;
        }
      }
    })();

    if (isProbe && !this.probePromise) {
      this.needsProbe = false;
      this.probePromise = reqPromise;
    }
    this.inFlight.set(url, reqPromise);
    return reqPromise;
  }

  _normalizeVideo(item, fallbackLanguage = 'Global') {
    const videoId = typeof item.id === 'string' ? item.id : item.id?.videoId;
    const snippet = item.snippet || {};
    const thumbs = snippet.thumbnails || {};
    const artworkUrl =
      thumbs.high?.url || thumbs.medium?.url || thumbs.default?.url || '';

    return {
      id: `yt-${videoId}`,
      provider: 'youtube',
      providerTrackId: String(videoId),
      title: decodeHtmlEntities(snippet.title || 'Untitled'),
      artist: decodeHtmlEntities(cleanChannelTitle(snippet.channelTitle)),
      album: 'YouTube Music',
      artworkUrl,
      streamUrl: '', // Played via official YouTube IFrame Player using providerTrackId
      externalUrl: `https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}`,
      duration: parseIsoDuration(item.contentDetails?.duration),
      language: fallbackLanguage,
      genre: fallbackLanguage !== 'Global' ? fallbackLanguage : 'Music',
      license: 'YouTube Official IFrame Player',
      playbackAllowed: true,
    };
  }

  async _persistTracksToMongo(tracks) {
    if (!isDbConnected() || !tracks.length) return;
    try {
      const ops = tracks.map((t) => ({
        updateOne: {
          filter: { provider: 'youtube', providerTrackId: t.providerTrackId },
          update: {
            $set: {
              provider: 'youtube',
              providerTrackId: t.providerTrackId,
              title: t.title,
              artist: t.artist,
              album: t.album,
              artworkUrl: t.artworkUrl,
              duration: t.duration,
              language: t.language,
              genre: t.genre,
              license: t.license,
              playbackAllowed: true,
              externalUrl: t.externalUrl,
              isExperimental: false,
            },
          },
          upsert: true,
        },
      }));
      await TrackModel.bulkWrite(ops, { ordered: false });
    } catch (err) {
      console.warn('[YouTubeProvider] Failed to cache tracks in MongoDB:', err.message);
    }
  }

  async _hydrateVideos(videoIds, fallbackLanguage = 'Global') {
    if (!videoIds.length) return [];
    const params = new URLSearchParams({
      part: 'snippet,contentDetails,status',
      id: videoIds.join(','),
    });
    const json = await this._fetchJson(`/videos?${params.toString()}`);
    return (json.items || [])
      .filter((v) => v?.id && v.status?.embeddable !== false)
      .map((v) => this._normalizeVideo(v, fallbackLanguage));
  }

  async searchTracks(query = '', filters = {}) {
    const cleanQuery = (query || '').trim();
    const directVideoId = extractYouTubeVideoId(cleanQuery);
    if (directVideoId) {
      const tracks = await this._hydrateVideos([directVideoId], 'Global');
      await this._persistTracksToMongo(tracks);
      return {
        provider: 'youtube',
        available: true,
        tracks,
      };
    }

    const lang = (filters.language || '').trim();
    const genre = (filters.genre || '').trim();

    const parts = [cleanQuery];
    if (lang && lang !== 'All' && !cleanQuery.toLowerCase().includes(lang.toLowerCase())) {
      parts.push(lang);
    }
    if (genre && genre !== 'All' && !cleanQuery.toLowerCase().includes(genre.toLowerCase())) {
      parts.push(genre);
    }
    let searchQuery = parts.filter(Boolean).join(' ').trim();
    if (!searchQuery) {
      searchQuery = 'latest Hindi Punjabi Bollywood songs 2025 2026';
    } else if (!/song|music|audio|track|mix|lofi|bhajan/i.test(searchQuery)) {
      searchQuery = `${searchQuery} song`;
    }

    const params = new URLSearchParams({
      part: 'snippet',
      type: 'video',
      videoCategoryId: '10', // Music
      videoEmbeddable: 'true',
      maxResults: '20',
      q: searchQuery,
    });
    if (lang && ['Hindi', 'Punjabi', 'Bhojpuri', 'Tamil', 'Telugu', 'Bengali', 'Marathi'].includes(lang)) {
      params.set('regionCode', 'IN');
    }

    const searchJson = await this._fetchJson(`/search?${params.toString()}`);
    const ids = (searchJson.items || [])
      .map((item) => item?.id?.videoId)
      .filter(Boolean);

    const tracks = await this._hydrateVideos(
      ids,
      lang && lang !== 'All' ? lang : 'Global'
    );
    await this._persistTracksToMongo(tracks);

    return {
      provider: 'youtube',
      available: true,
      tracks,
    };
  }

  async getTrackDetails(trackId) {
    if (!trackId) return null;
    const rawId = trackId.startsWith('yt-') ? trackId.slice(3) : trackId;
    try {
      const tracks = await this._hydrateVideos([rawId]);
      if (!tracks.length) return null;
      await this._persistTracksToMongo(tracks);
      return tracks[0];
    } catch {
      return null;
    }
  }

  async getStream(trackId) {
    const rawId = trackId.startsWith('yt-') ? trackId.slice(3) : trackId;
    return {
      provider: 'youtube',
      playbackAllowed: true,
      streamUrl: '',
      providerTrackId: rawId,
    };
  }

  async getAlbums(query = '') {
    const q = (query || '').trim() || 'Latest Bollywood Hindi Punjabi hits';
    const params = new URLSearchParams({
      part: 'snippet',
      type: 'playlist',
      maxResults: '16',
      q,
    });
    const json = await this._fetchJson(`/search?${params.toString()}`);
    const albums = (json.items || []).map((p) => {
      const pid = p.id?.playlistId;
      const thumbs = p.snippet?.thumbnails || {};
      return {
        id: `yt-pl-${pid}`,
        title: p.snippet?.title || 'Untitled Playlist',
        artist: cleanChannelTitle(p.snippet?.channelTitle),
        artworkUrl: thumbs.high?.url || thumbs.medium?.url || thumbs.default?.url || '',
        externalUrl: pid ? `https://www.youtube.com/playlist?list=${encodeURIComponent(pid)}` : 'https://www.youtube.com',
        provider: 'youtube',
      };
    });
    return { provider: 'youtube', available: true, albums };
  }

  async getArtists(query = '') {
    const q = (query || '').trim() || 'top Indian singers Hindi Punjabi';
    const params = new URLSearchParams({
      part: 'snippet',
      type: 'channel',
      maxResults: '16',
      q,
    });
    const json = await this._fetchJson(`/search?${params.toString()}`);
    const artists = (json.items || []).map((c) => {
      const cid = c.id?.channelId;
      const thumbs = c.snippet?.thumbnails || {};
      return {
        id: `yt-ch-${cid}`,
        name: cleanChannelTitle(c.snippet?.title),
        artworkUrl: thumbs.high?.url || thumbs.medium?.url || thumbs.default?.url || '',
        externalUrl: cid ? `https://www.youtube.com/channel/${encodeURIComponent(cid)}` : 'https://www.youtube.com',
        provider: 'youtube',
      };
    });
    return { provider: 'youtube', available: true, artists };
  }

  async getRecommendations({ seedTrackId = '', genre = '', artist = '', excludeIds = [] } = {}) {
    const excluded = new Set(excludeIds);
    if (seedTrackId) excluded.add(seedTrackId);

    const q = [artist, genre].filter(Boolean).join(' ').trim() || 'trending Hindi Punjabi songs';
    const { tracks } = await this.searchTracks(q);
    const filtered = tracks.filter((t) => !excluded.has(t.id)).slice(0, 12);
    return { provider: 'youtube', available: true, tracks: filtered };
  }
}
