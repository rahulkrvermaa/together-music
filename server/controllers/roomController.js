import { isValidRoomId } from '../utils/tokens.js';
import {
  addToQueue,
  createOrUpdateGuestSession,
  createRoom,
  getRoomState,
  getUserLibrary,
  joinRoom,
  listPublicRooms,
  removeFromQueue,
  saveUserLibrary,
} from '../services/roomStore.js';
import { resolveTrackById } from './musicController.js';

export async function createGuestSession(req, res) {
  const { displayName } = req.body || {};
  const session = await createOrUpdateGuestSession(displayName, req.user || null);
  res.json(session);
}

export async function handleGetLibrary(req, res) {
  const library = await getUserLibrary(req.user.userId);
  res.json(library);
}

export async function handleSaveLibrary(req, res) {
  const { favourites, playlists } = req.body || {};
  const saved = await saveUserLibrary(req.user.userId, { favourites, playlists });
  res.json(saved);
}

export async function getRooms(_req, res) {
  const rooms = await listPublicRooms();
  res.json({ rooms });
}

export async function handleCreateRoom(req, res) {
  const { name, isPrivate, initialTrackId } = req.body || {};
  const initialTrack = initialTrackId ? await resolveTrackById(initialTrackId) : null;
  const state = await createRoom({
    name,
    isPrivate: Boolean(isPrivate),
    hostUser: req.user,
    initialTrack,
  });
  req.app.get('io')?.emit('rooms-updated');
  res.status(201).json(state);
}

export async function handleGetRoom(req, res) {
  const { roomId } = req.params;
  if (!isValidRoomId(roomId)) {
    return res.status(400).json({ error: 'Invalid room ID format.' });
  }
  const state = await getRoomState(roomId, resolveTrackById);
  if (!state) {
    return res.status(404).json({ error: 'Listening room not found or no longer active.' });
  }
  return res.json(state);
}

export async function handleJoinRoom(req, res) {
  const { roomId } = req.params;
  if (!isValidRoomId(roomId)) {
    return res.status(400).json({ error: 'Invalid room ID format.' });
  }
  const state = await joinRoom({ roomId, user: req.user });
  if (!state) {
    return res.status(404).json({ error: 'Listening room not found or no longer active.' });
  }
  return res.json(state);
}

export async function handleGetQueue(req, res) {
  const { roomId } = req.params;
  if (!isValidRoomId(roomId)) {
    return res.status(400).json({ error: 'Invalid room ID format.' });
  }
  const state = await getRoomState(roomId, resolveTrackById);
  if (!state) {
    return res.status(404).json({ error: 'Room not found.' });
  }
  return res.json({ queue: state.queue });
}

export async function handleAddToQueue(req, res) {
  const { roomId } = req.params;
  const { trackId } = req.body || {};
  if (!isValidRoomId(roomId)) {
    return res.status(400).json({ error: 'Invalid room ID format.' });
  }
  const state = await getRoomState(roomId);
  if (!state) {
    return res.status(404).json({ error: 'Room not found.' });
  }
  const track = await resolveTrackById(trackId);
  if (!track) {
    return res.status(404).json({ error: 'Track not found.' });
  }
  const queue = await addToQueue({ roomId, track, user: req.user });
  return res.status(201).json({ queue });
}

export async function handleRemoveFromQueue(req, res) {
  const { roomId, itemId } = req.params;
  if (!isValidRoomId(roomId)) {
    return res.status(400).json({ error: 'Invalid room ID format.' });
  }
  const state = await getRoomState(roomId);
  if (!state) {
    return res.status(404).json({ error: 'Room not found.' });
  }
  if (state.room.hostId !== req.user.userId) {
    return res.status(403).json({ error: 'Only the room host can remove tracks from the queue.' });
  }
  const queue = await removeFromQueue({ roomId, itemId });
  return res.json({ queue });
}
