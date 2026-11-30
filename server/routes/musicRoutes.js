import { Router } from 'express';
import {
  getAlbums,
  getArtists,
  getProvidersStatus,
  getRecommendations,
  getTrackDetails,
  searchMusic,
  streamFallbackTrack,
} from '../controllers/musicController.js';

const router = Router();

router.get('/providers', getProvidersStatus);
router.get('/search', searchMusic);
router.get('/recommendations', getRecommendations);
router.get('/albums', getAlbums);
router.get('/artists', getArtists);
router.get('/track/:trackId', getTrackDetails);
router.get('/fallback-stream/:trackId', streamFallbackTrack);

export default router;
