import { MusicProvider } from './MusicProvider.js';
import { isDbConnected } from '../config/db.js';
import { TrackModel } from '../models/Track.js';
import {
  getFallbackAlbums,
  getFallbackArtists,
  getFallbackTrackById,
  getFallbackTracks,
} from './fallbackCatalog.js';

const AUDIUS_API_BASE = 'https://api.audius.co/v1';
const REQUEST_TIMEOUT_MS = 8000;
const CACHE_TTL_MS = 5 * 60 * 1000;
const MAX_CACHE_ENTRIES = 100;

/**
 * Official Audius Public Music API Provider.
 * Uses documented public endpoints at https://api.audius.co/v1 (no API key required).
 */
export class AudiusProvider extends MusicProvider {
  constructor() {
    super('audius');
    this.cache = new Map();
    this.lastHealthy = true;
  }

  getAppName() {
    return (process.env.AUDIUS_APP_NAME || 'TOGETHER').trim();
  }

  getStatus() {
    return {
      provider: 'audius',
      available: this.lastHealthy,
      playbackAllowed: true,
      reason: this.lastHealthy
        ? 'Connected to official Audius public music API (search, artwork, and streaming).'
        : 'Audius API temporarily unavailable — automatically using built-in fallback catalog.',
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
    const url = `${AUDIUS_API_BASE}${path}`;
    const cached = this._getCached(url);
    if (cached) return cached;

    try {
      const res = await fetch(url, {
        method: 'GET',
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
      if (!res.ok) {
        throw new Error(`Audius API returned HTTP ${res.status}`);
      }
      const json = await res.json();
      this.lastHealthy = true;
      this._setCached(url, json);
      return json;
    } catch (err) {
      this.lastHealthy = false;
      throw err;
    }
  }

  _normalizeTrack(item, fallbackLanguage = 'Global') {
    const rawId = String(item.id);
    const appName = encodeURIComponent(this.getAppName());
    return {
      id: `audius-${rawId}`,
      provider: 'audius',
      providerTrackId: rawId,
      title: item.title || 'Untitled',
      artist: item.user?.name || item.user?.handle || 'Unknown Artist',
      album: item.genre || 'Audius',
      artworkUrl: item.artwork?.['480x480'] || item.artwork?.['150x150'] || '',
      streamUrl: `${AUDIUS_API_BASE}/tracks/${encodeURIComponent(rawId)}/stream?app_name=${appName}`,
      externalUrl: item.permalink ? `https://audius.co${item.permalink}` : 'https://audius.co',
      duration: Number(item.duration) || 0,
      language: fallbackLanguage,
      genre: item.genre || 'Music',
      license: 'Audius Official Public API',
      playbackAllowed: true,
    };
  }

  async _persistTracksToMongo(tracks) {
    if (!isDbConnected() || !tracks.length) return;
    try {
      const ops = tracks.map((t) => ({
        updateOne: {
          filter: { provider: 'audius', providerTrackId: t.providerTrackId },
          update: {
            $set: {
              provider: 'audius',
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
      console.warn('[AudiusProvider] Failed to cache tracks in MongoDB:', err.message);
    }
  }

  async searchTracks(query = '', filters = {}) {
    const appName = this.getAppName();
    const cleanQuery = (query || '').trim();
    const lang = (filters.language || '').trim();
    const genre = (filters.genre || '').trim();

    const searchTerms = [cleanQuery];
    if (lang && lang !== 'All' && !cleanQuery.toLowerCase().includes(lang.toLowerCase())) {
      searchTerms.push(lang);
    }
    if (genre && genre !== 'All' && !cleanQuery.toLowerCase().includes(genre.toLowerCase())) {
      searchTerms.push(genre);
    }
    const combinedQuery = searchTerms.filter(Boolean).join(' ').trim();

    try {
      let json;
      if (combinedQuery) {
        const params = new URLSearchParams({
          query: combinedQuery,
          app_name: appName,
          limit: '24',
        });
        json = await this._fetchJson(`/tracks/search?${params.toString()}`);
      } else {
        const params = new URLSearchParams({
          app_name: appName,
          limit: '24',
        });
        json = await this._fetchJson(`/tracks/trending?${params.toString()}`);
      }

      let list = Array.isArray(json.data) ? json.data : [];

      // If a specific multi-word query returned 0 tracks on Audius, retry with broader keyword or trending
      if (list.length === 0 && combinedQuery) {
        const keywords = combinedQuery.split(/[\s-]+/).filter((w) => w.length >= 3);
        for (const kw of keywords.slice(0, 2)) {
          const kwParams = new URLSearchParams({ query: kw, app_name: appName, limit: '24' });
          const kwJson = await this._fetchJson(`/tracks/search?${kwParams.toString()}`);
          if (Array.isArray(kwJson.data) && kwJson.data.length > 0) {
            list = kwJson.data;
            break;
          }
        }
        if (list.length === 0) {
          const trendParams = new URLSearchParams({ app_name: appName, limit: '24' });
          const trendJson = await this._fetchJson(`/tracks/trending?${trendParams.toString()}`);
          list = Array.isArray(trendJson.data) ? trendJson.data : [];
        }
      }

      const tracks = list
        .filter((item) => item?.id && item?.is_streamable !== false)
        .map((item) => this._normalizeTrack(item, lang && lang !== 'All' ? lang : 'Global'));

      await this._persistTracksToMongo(tracks);

      return {
        provider: 'audius',
        available: true,
        tracks,
      };
    } catch (err) {
      const fallbackTracks = getFallbackTracks(cleanQuery, filters);
      return {
        provider: 'fallback',
        available: false,
        fallback: true,
        tracks: fallbackTracks,
        message: `Live API unavailable (${err.message}). Showing built-in catalog.`,
      };
    }
  }

  async getTrackDetails(trackId) {
    if (!trackId) return null;
    if (trackId.startsWith('fallback-')) {
      return getFallbackTrackById(trackId);
    }
    const rawId = trackId.startsWith('audius-') ? trackId.slice(7) : trackId;
    try {
      const params = new URLSearchParams({ app_name: this.getAppName() });
      const json = await this._fetchJson(`/tracks/${encodeURIComponent(rawId)}?${params.toString()}`);
      if (!json?.data?.id) return null;
      const track = this._normalizeTrack(json.data);
      await this._persistTracksToMongo([track]);
      return track;
    } catch {
      return getFallbackTrackById(trackId);
    }
  }

  async getStream(trackId) {
    const rawId = trackId.startsWith('audius-') ? trackId.slice(7) : trackId;
    const appName = encodeURIComponent(this.getAppName());
    return {
      provider: 'audius',
      playbackAllowed: true,
      streamUrl: `${AUDIUS_API_BASE}/tracks/${encodeURIComponent(rawId)}/stream?app_name=${appName}`,
    };
  }

  async getAlbums(query = '') {
    const q = (query || '').trim() || 'Bollywood';
    try {
      const params = new URLSearchParams({
        query: q,
        app_name: this.getAppName(),
        limit: '16',
      });
      const json = await this._fetchJson(`/playlists/search?${params.toString()}`);
      const albums = (json.data || []).map((p) => ({
        id: `audius-pl-${p.id}`,
        title: p.playlist_name || 'Untitled Playlist',
        artist: p.user?.name || 'Audius Curator',
        artworkUrl: p.artwork?.['480x480'] || p.artwork?.['150x150'] || '',
        externalUrl: p.permalink ? `https://audius.co${p.permalink}` : 'https://audius.co',
        provider: 'audius',
      }));
      return { provider: 'audius', available: true, albums };
    } catch (err) {
      return {
        provider: 'fallback',
        available: false,
        fallback: true,
        albums: getFallbackAlbums(query),
        message: `Live API unavailable (${err.message}). Showing built-in playlists.`,
      };
    }
  }

  async getArtists(query = '') {
    const cleanQuery = (query || '').trim();
    try {
      let artists = [];
      if (!cleanQuery) {
        // Derive real active artists from trending tracks so Home doesn't show spam accounts
        const params = new URLSearchParams({
          app_name: this.getAppName(),
          limit: '30',
        });
        const json = await this._fetchJson(`/tracks/trending?${params.toString()}`);
        const seen = new Set();
        for (const item of json.data || []) {
          const u = item?.user;
          if (!u?.id || seen.has(u.id)) continue;
          const pic = u.profile_picture?.['480x480'] || u.profile_picture?.['150x150'] || item.artwork?.['480x480'] || '';
          if (!pic) continue;
          seen.add(u.id);
          artists.push({
            id: `audius-usr-${u.id}`,
            name: u.name || u.handle || 'Artist',
            artworkUrl: pic,
            externalUrl: u.handle ? `https://audius.co/${u.handle}` : 'https://audius.co',
            provider: 'audius',
          });
          if (artists.length >= 16) break;
        }
      } else {
        const params = new URLSearchParams({
          query: cleanQuery,
          app_name: this.getAppName(),
          limit: '24',
        });
        const json = await this._fetchJson(`/users/search?${params.toString()}`);
        const mapped = (json.data || []).map((u) => ({
          id: `audius-usr-${u.id}`,
          name: u.name || u.handle || 'Artist',
          artworkUrl: u.profile_picture?.['480x480'] || u.profile_picture?.['150x150'] || '',
          externalUrl: u.handle ? `https://audius.co/${u.handle}` : 'https://audius.co',
          provider: 'audius',
        }));
        const withPic = mapped.filter((a) => Boolean(a.artworkUrl));
        artists = (withPic.length >= 4 ? withPic : mapped).slice(0, 16);
      }

      return {
        provider: 'audius',
        available: true,
        artists,
      };
    } catch (err) {
      return {
        provider: 'fallback',
        available: false,
        fallback: true,
        artists: getFallbackArtists(query),
        message: `Live API unavailable (${err.message}). Showing built-in artists.`,
      };
    }
  }

  async getRecommendations({ seedTrackId = '', genre = '', artist = '', excludeIds = [] } = {}) {
    const appName = this.getAppName();
    const excluded = new Set(excludeIds);
    if (seedTrackId) excluded.add(seedTrackId);

    try {
      let json;
      const queryTerm = [genre, artist].filter(Boolean).join(' ').trim();
      if (queryTerm) {
        const params = new URLSearchParams({
          query: queryTerm,
          app_name: appName,
          limit: '20',
        });
        json = await this._fetchJson(`/tracks/search?${params.toString()}`);
      } else {
        const params = new URLSearchParams({
          app_name: appName,
          limit: '20',
        });
        json = await this._fetchJson(`/tracks/trending?${params.toString()}`);
      }

      let list = Array.isArray(json.data) ? json.data : [];
      // Fallback to trending if genre+artist query returned too few results
      if (list.length < 4 && queryTerm) {
        const params = new URLSearchParams({ app_name: appName, limit: '20' });
        const trendingJson = await this._fetchJson(`/tracks/trending?${params.toString()}`);
        list = [...list, ...(Array.isArray(trendingJson.data) ? trendingJson.data : [])];
      }

      const seen = new Set();
      const tracks = [];
      for (const item of list) {
        if (!item?.id || item?.is_streamable === false) continue;
        const normalizedId = `audius-${item.id}`;
        if (excluded.has(normalizedId) || seen.has(normalizedId)) continue;
        seen.add(normalizedId);
        tracks.push(this._normalizeTrack(item, genre || 'Recommended'));
        if (tracks.length >= 12) break;
      }

      await this._persistTracksToMongo(tracks);
      return { provider: 'audius', available: true, tracks };
    } catch (err) {
      const excludedSet = new Set(excludeIds);
      if (seedTrackId) excludedSet.add(seedTrackId);
      const genreMatches = getFallbackTracks(genre || artist, { genre })
        .filter((t) => !excludedSet.has(t.id));
      const allUnexcluded = getFallbackTracks().filter((t) => !excludedSet.has(t.id));
      const tracks =
        genreMatches.length > 0
          ? genreMatches
          : allUnexcluded.length > 0
            ? allUnexcluded
            : getFallbackTracks();
      return {
        provider: 'fallback',
        available: false,
        fallback: true,
        tracks,
        message: `Live API unavailable (${err.message}). Showing built-in recommendations.`,
      };
    }
  }
}
