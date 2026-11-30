import { asyncRoute } from '../middleware/asyncRoute.js';
import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import {
  getRooms,
  handleAddToQueue,
  handleCreateRoom,
  handleGetQueue,
  handleGetRoom,
  handleJoinRoom,
  handleRemoveFromQueue,
} from '../controllers/roomController.js';

const router = Router();

router.get('/', asyncRoute(getRooms));
router.post('/', requireAuth, asyncRoute(handleCreateRoom));
router.get('/:roomId', asyncRoute(handleGetRoom));
router.post('/:roomId/join', requireAuth, asyncRoute(handleJoinRoom));
router.get('/:roomId/queue', asyncRoute(handleGetQueue));
router.post('/:roomId/queue', requireAuth, asyncRoute(handleAddToQueue));
router.delete('/:roomId/queue/:itemId', requireAuth, asyncRoute(handleRemoveFromQueue));

export default router;
