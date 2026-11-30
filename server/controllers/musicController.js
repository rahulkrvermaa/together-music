import { AudiusProvider } from '../providers/AudiusProvider.js';
import { YouTubeProvider } from '../providers/YouTubeProvider.js';
import { getFallbackWavBuffer } from '../providers/fallbackCatalog.js';
import { isDbConnected } from '../config/db.js';
import { TrackModel } from '../models/Track.js';
import { fetchLyrics, translateLines } from '../services/lyricsService.js';
import { generateAiPlaylistPlan } from '../services/aiPlaylistService.js';

const youtubeProvider = new YouTubeProvider();
const audiusProvider = new AudiusProvider();

async function resolveFromMongoCache(trackId) {
  if (!isDbConnected() || !trackId) return null;
  try {
    let provider = 'audius';
    let providerTrackId = trackId;
    if (trackId.startsWith('yt-')) {
      provider = 'youtube';
      providerTrackId = trackId.slice(3);
    } else if (trackId.startsWith('audius-')) {
      provider = 'audius';
      providerTrackId = trackId.slice(7);
    }
    const doc = await TrackModel.findOne({ provider, providerTrackId }).lean();
    if (!doc) return null;
    return {
      id: trackId,
      provider: doc.provider,
      providerTrackId: doc.providerTrackId,
      title: doc.title,
      artist: doc.artist,
      album: doc.album,
      artworkUrl: doc.artworkUrl,
      streamUrl:
        doc.provider === 'audius'
          ? `https://api.audius.co/v1/tracks/${encodeURIComponent(doc.providerTrackId)}/stream?app_name=${encodeURIComponent((process.env.AUDIUS_APP_NAME || 'TOGETHER').trim())}`
          : '',
      externalUrl: doc.externalUrl || '',
      duration: doc.duration || 0,
      language: doc.language || 'Global',
      genre: doc.genre || 'Music',
      license: doc.license || '',
      playbackAllowed: true,
    };
  } catch {
    return null;
  }
}

export async function resolveTrackById(trackId) {
  if (!trackId) return null;
  if (trackId.startsWith('yt-')) {
    if (youtubeProvider.isAvailableNow()) {
      const ytTrack = await youtubeProvider.getTrackDetails(trackId);
      if (ytTrack) return ytTrack;
    }
    return resolveFromMongoCache(trackId);
  }
  const audiusTrack = await audiusProvider.getTrackDetails(trackId);
  if (audiusTrack) return audiusTrack;
  return resolveFromMongoCache(trackId);
}

export function getProvidersStatus(_req, res) {
  res.json({
    providers: [
      youtubeProvider.getStatus(),
      audiusProvider.getStatus(),
    ],
  });
}

async function withYouTubeFallback(ytCall, audiusCall) {
  if (youtubeProvider.isAvailableNow()) {
    try {
      return await ytCall();
    } catch (err) {
      console.warn('[MusicController] YouTube unavailable, switching to Audius:', err.message);
    }
  }
  return audiusCall();
}

export async function searchMusic(req, res) {
  const { q = '', language = '', genre = '' } = req.query;
  const result = await withYouTubeFallback(
    () => youtubeProvider.searchTracks(q, { language, genre }),
    () => audiusProvider.searchTracks(q, { language, genre })
  );
  return res.json(result);
}

export async function getRecommendations(req, res) {
  const { seedTrackId = '', genre = '', artist = '', exclude = '' } = req.query;
  const excludeIds = exclude ? exclude.split(',').map((s) => s.trim()).filter(Boolean) : [];
  const result = await withYouTubeFallback(
    () => youtubeProvider.getRecommendations({ seedTrackId, genre, artist, excludeIds }),
    () => audiusProvider.getRecommendations({ seedTrackId, genre, artist, excludeIds })
  );
  return res.json(result);
}

export async function getTrackDetails(req, res) {
  const { trackId } = req.params;
  const track = await resolveTrackById(trackId);
  if (!track) {
    return res.status(404).json({ error: 'Track not found.' });
  }
  return res.json({ track });
}

export async function getAlbums(req, res) {
  const { q = '' } = req.query;
  const result = await withYouTubeFallback(
    () => youtubeProvider.getAlbums(q),
    () => audiusProvider.getAlbums(q)
  );
  return res.json(result);
}

export async function getArtists(req, res) {
  const { q = '' } = req.query;
  const result = await withYouTubeFallback(
    () => youtubeProvider.getArtists(q),
    () => audiusProvider.getArtists(q)
  );
  return res.json(result);
}

export async function fetchAutoDjTrack({ vibe = 'Hindi Bollywood', currentTrack = null, excludeIds = [] } = {}) {
  const excluded = new Set(excludeIds);
  if (currentTrack?.id) excluded.add(currentTrack.id);

  try {
    const result = await withYouTubeFallback(
      () =>
        youtubeProvider.getRecommendations({
          seedTrackId: currentTrack?.id || '',
          genre: vibe,
          artist: '',
          excludeIds: Array.from(excluded),
        }),
      () =>
        audiusProvider.getRecommendations({
          seedTrackId: currentTrack?.id || '',
          genre: vibe,
          artist: '',
          excludeIds: Array.from(excluded),
        })
    );
    const list = result?.tracks || [];
    if (list.length === 0) return null;
    const pool = list.filter((t) => !excluded.has(t.id));
    const choices = pool.length > 0 ? pool : list.filter((t) => t.id !== currentTrack?.id);
    const finalPool = choices.length > 0 ? choices : list;
    return finalPool[Math.floor(Math.random() * finalPool.length)];
  } catch {
    return null;
  }
}

export async function getLyrics(req, res) {
  const { title = '', artist = '' } = req.query;
  const result = await fetchLyrics({ title, artist });
  return res.json(result);
}

export async function translateLyricsHandler(req, res) {
  const { lines = [], target = 'en' } = req.body || {};
  const translated = await translateLines(lines, target);
  return res.json({ target, translated });
}

export async function generateSmartPlaylist(req, res) {
  const rawPrompt = String(req.body?.prompt || '').trim().slice(0, 120);
  if (!rawPrompt) {
    return res.status(400).json({ error: 'Prompt is required.' });
  }

  const fallbackTitle = rawPrompt
    .split(/\s+/)
    .map((w) => (w ? w[0].toUpperCase() + w.slice(1) : ''))
    .join(' ');

  const aiPlan = await generateAiPlaylistPlan(rawPrompt);
  if (aiPlan?.queries?.length) {
    const searchResults = await Promise.allSettled(
      aiPlan.queries.slice(0, 6).map((q) =>
        withYouTubeFallback(
          () => youtubeProvider.searchTracks(q, {}),
          () => audiusProvider.searchTracks(q, {})
        )
      )
    );
    const seen = new Set();
    const tracks = [];
    for (const r of searchResults) {
      if (r.status !== 'fulfilled') continue;
      const first = (r.value?.tracks || []).find((t) => t?.id && !seen.has(t.id));
      if (first) {
        seen.add(first.id);
        tracks.push(first);
      }
    }
    if (tracks.length < 6) {
      const broad = await withYouTubeFallback(
        () => youtubeProvider.searchTracks(rawPrompt, {}),
        () => audiusProvider.searchTracks(rawPrompt, {})
      );
      for (const t of broad?.tracks || []) {
        if (t?.id && !seen.has(t.id)) {
          seen.add(t.id);
          tracks.push(t);
          if (tracks.length >= 12) break;
        }
      }
    }
    if (tracks.length > 0) {
      return res.json({
        name: aiPlan.title || fallbackTitle,
        description: aiPlan.description || `AI mix for "${rawPrompt}"`,
        aiPowered: true,
        model: aiPlan.model,
        tracks,
      });
    }
  }

  const result = await withYouTubeFallback(
    () => youtubeProvider.searchTracks(rawPrompt, {}),
    () => audiusProvider.searchTracks(rawPrompt, {})
  );
  const tracks = (result?.tracks || []).slice(0, 15);
  return res.json({
    name: fallbackTitle,
    description: `Generated mix for "${rawPrompt}"`,
    aiPowered: false,
    tracks,
  });
}

export function streamFallbackTrack(req, res) {
  const { trackId } = req.params;
  const buffer = getFallbackWavBuffer(trackId);
  const total = buffer.length;
  const range = req.headers.range;

  res.setHeader('Accept-Ranges', 'bytes');
  res.setHeader('Content-Type', 'audio/wav');
  res.setHeader('Cache-Control', 'public, max-age=3600');

  if (range) {
    const match = /^bytes=(\d*)-(\d*)$/.exec(range);
    if (!match || (!match[1] && !match[2])) {
      return res.status(416).setHeader('Content-Range', `bytes */${total}`).end();
    }
    const suffix = !match[1];
    const start = suffix ? Math.max(0, total - Number(match[2])) : Number(match[1]);
    const end = !suffix && match[2] ? Math.min(Number(match[2]), total - 1) : total - 1;
    if (start >= total || start > end) {
      return res.status(416).setHeader('Content-Range', `bytes */${total}`).end();
    }
    res.status(206);
    res.setHeader('Content-Range', `bytes ${start}-${end}/${total}`);
    res.setHeader('Content-Length', end - start + 1);
    return res.end(buffer.subarray(start, end + 1));
  }

  res.setHeader('Content-Length', total);
  return res.end(buffer);
}
