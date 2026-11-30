import { Router } from 'express';
import { musicSearchLimiter } from '../middleware/auth.js';
import {
  generateSmartPlaylist,
  getAlbums,
  getArtists,
  getLyrics,
  getProvidersStatus,
  getRecommendations,
  getTrackDetails,
  searchMusic,
  streamFallbackTrack,
  translateLyricsHandler,
} from '../controllers/musicController.js';

const router = Router();

router.get('/providers', getProvidersStatus);
router.get('/search', musicSearchLimiter, searchMusic);
router.get('/recommendations', musicSearchLimiter, getRecommendations);
router.post('/playlist-generate', musicSearchLimiter, generateSmartPlaylist);
router.get('/albums', getAlbums);
router.get('/artists', getArtists);
router.get('/lyrics', getLyrics);
router.post('/lyrics/translate', translateLyricsHandler);
router.get('/track/:trackId', getTrackDetails);
router.get('/fallback-stream/:trackId', streamFallbackTrack);

export default router;
