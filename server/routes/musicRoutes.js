import { asyncRoute } from '../middleware/asyncRoute.js';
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

router.get('/providers', asyncRoute(getProvidersStatus));
router.get('/search', musicSearchLimiter, asyncRoute(searchMusic));
router.get('/recommendations', musicSearchLimiter, asyncRoute(getRecommendations));
router.post('/playlist-generate', musicSearchLimiter, asyncRoute(generateSmartPlaylist));
router.get('/albums', asyncRoute(getAlbums));
router.get('/artists', asyncRoute(getArtists));
router.get('/lyrics', asyncRoute(getLyrics));
router.post('/lyrics/translate', asyncRoute(translateLyricsHandler));
router.get('/track/:trackId', asyncRoute(getTrackDetails));
router.get('/fallback-stream/:trackId', asyncRoute(streamFallbackTrack));

export default router;
