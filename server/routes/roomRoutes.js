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

router.get('/', getRooms);
router.post('/', requireAuth, handleCreateRoom);
router.get('/:roomId', handleGetRoom);
router.post('/:roomId/join', requireAuth, handleJoinRoom);
router.get('/:roomId/queue', handleGetQueue);
router.post('/:roomId/queue', requireAuth, handleAddToQueue);
router.delete('/:roomId/queue/:itemId', requireAuth, handleRemoveFromQueue);

export default router;
