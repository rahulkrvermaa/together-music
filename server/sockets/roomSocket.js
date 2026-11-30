import { verifySessionToken, isValidRoomId } from '../utils/tokens.js';
import {
  addToQueue,
  closeRoom,
  createRoom,
  getRoomState,
  joinRoom,
  popNextFromQueue,
  removeFromQueue,
  reorderQueue,
  setCoHost,
  setListenerConnected,
  transferHost,
  updatePlayback,
  updateRoomSettings,
} from '../services/roomStore.js';
import { fetchAutoDjTrack, resolveTrackById } from '../controllers/musicController.js';

const PLAYBACK_LEAD_MS = 250;
const roomRequests = new Map(); // roomId -> Array<{ requestId, track, requestedBy, requestedByName, timestamp }>
const roomRecentTracks = new Map(); // roomId -> Array<string>
const roomHistory = new Map(); // roomId -> Array<track>
const roomMessages = new Map(); // roomId -> Array<msg>

function recordRoomTrack(roomId, trackId) {
  if (!roomId || !trackId) return;
  const list = roomRecentTracks.get(roomId) || [];
  const next = [trackId, ...list.filter((id) => id !== trackId)].slice(0, 15);
  roomRecentTracks.set(roomId, next);
}

function pushRoomHistory(roomId, track) {
  if (!roomId || !track?.id) return;
  const list = roomHistory.get(roomId) || [];
  roomHistory.set(roomId, [...list.slice(-19), track]);
}

export function purgeRoomEphemeralState(roomIds = []) {
  for (const id of roomIds) {
    roomRequests.delete(id);
    roomRecentTracks.delete(id);
    roomHistory.delete(id);
    roomMessages.delete(id);
  }
}

function hasRoomControl(room, userId) {
  if (!room || !userId) return false;
  return room.hostId === userId || (Array.isArray(room.coHostIds) && room.coHostIds.includes(userId));
}

function computeServerPosition(playback) {
  if (!playback) return 0;
  if (playback.status !== 'playing') return playback.position || 0;
  const elapsed = Math.max(0, (Date.now() - playback.startedAt) / 1000);
  return (playback.position || 0) + elapsed;
}

export function registerRoomSockets(io) {
  io.use((socket, next) => {
    const token = socket.handshake.auth?.token;
    const payload = verifySessionToken(token);
    if (!payload?.userId) {
      return next(new Error('Unauthorized: invalid session token'));
    }
    socket.user = {
      userId: payload.userId,
      displayName: payload.displayName || 'Listener',
      avatar: (payload.displayName || 'L').slice(0, 2).toUpperCase(),
    };
    socket.activeRooms = new Set();
    return next();
  });

  const advancingRooms = new Set();
  io.on('connection', (socket) => {
    let windowStart = Date.now();
    let count = 0;
    function onCommand(event, handler) {
      socket.on(event, async (payload, ack) => {
        const fail = (error) => {
          if (typeof ack === 'function') ack({ ok: false, error });
          else socket.emit('connection-error', { message: error });
        };
        if (Date.now() - windowStart >= 10000) {
          windowStart = Date.now();
          count = 0;
        }
        if (++count > 150) return fail('Room controls are busy. Try again shortly.');
        if (!['sync:ping', 'create-room', 'join-room'].includes(event) &&
            !socket.activeRooms.has(payload?.roomId)) return fail('Join the room first.');
        try {
          if (event === 'host-next') {
            if (advancingRooms.has(payload.roomId)) return fail('Track change in progress.');
            advancingRooms.add(payload.roomId);
            try {
              await handler(payload, ack);
            } finally {
              advancingRooms.delete(payload.roomId);
            }
          } else {
            await handler(payload ?? {}, ack);
          }
        } catch {
          fail('The room request could not be completed.');
        }
      });
    }

    // Clock offset ping/pong
    onCommand('sync:ping', (clientTime, ack) => {
      if (typeof ack === 'function') {
        ack({ clientTime, serverTime: Date.now() });
      }
    });

    onCommand('create-room', async ({ name, isPrivate, initialTrackId } = {}, ack) => {
      try {
        const initialTrack = initialTrackId ? await resolveTrackById(initialTrackId) : null;
        const state = await createRoom({
          name,
          isPrivate: Boolean(isPrivate),
          hostUser: socket.user,
          initialTrack,
        });
        socket.join(state.room.roomId);
        socket.activeRooms.add(state.room.roomId);
        socket.emit('room-created', state);
        socket.emit('room-state', state);
        io.emit('rooms-updated');
        if (typeof ack === 'function') ack({ ok: true, state });
      } catch (err) {
        socket.emit('connection-error', { message: err.message });
        if (typeof ack === 'function') ack({ ok: false, error: err.message });
      }
    });

    onCommand('join-room', async ({ roomId } = {}, ack) => {
      try {
        if (!isValidRoomId(roomId)) {
          const msg = 'Invalid room ID format.';
          socket.emit('connection-error', { message: msg });
          if (typeof ack === 'function') ack({ ok: false, error: msg });
          return;
        }
        const state = await joinRoom({ roomId, user: socket.user });
        if (!state) {
          const msg = 'Listening room not found or no longer active.';
          socket.emit('connection-error', { message: msg });
          if (typeof ack === 'function') ack({ ok: false, error: msg });
          return;
        }
        if (!state.currentTrack && state.room.playback?.trackId) {
          state.currentTrack = await resolveTrackById(state.room.playback.trackId);
        }
        socket.join(roomId);
        socket.activeRooms.add(roomId);
        socket.emit('room-joined', state);
        socket.emit('room-state', state);
        socket.emit('song-requests-updated', {
          roomId,
          requests: roomRequests.get(roomId) || [],
        });
        socket.emit('room-chat-history', {
          roomId,
          messages: roomMessages.get(roomId) || [],
        });
        socket.to(roomId).emit('listener-joined', {
          roomId,
          listener: state.listeners.find((l) => l.userId === socket.user.userId),
          listeners: state.listeners,
        });
        io.emit('rooms-updated');
        if (typeof ack === 'function') ack({ ok: true, state });
      } catch (err) {
        socket.emit('connection-error', { message: err.message });
        if (typeof ack === 'function') ack({ ok: false, error: err.message });
      }
    });

    onCommand('leave-room', async ({ roomId } = {}) => {
      if (!roomId) return;
      socket.leave(roomId);
      socket.activeRooms.delete(roomId);
      await setListenerConnected(roomId, socket.user.userId, false);
      const state = await getRoomState(roomId, resolveTrackById);
      if (state) {
        io.to(roomId).emit('listener-left', {
          roomId,
          userId: socket.user.userId,
          displayName: socket.user.displayName,
          listeners: state.listeners,
        });
      }
    });

    onCommand('request-room-state', async ({ roomId } = {}, ack) => {
      try {
        if (!isValidRoomId(roomId) || !socket.activeRooms.has(roomId)) {
          if (typeof ack === 'function') ack({ ok: false, error: 'Join the room first.' });
          return;
        }
        const state = await getRoomState(roomId, resolveTrackById);
        if (!state) {
          socket.emit('connection-error', { message: 'Room not found.' });
          if (typeof ack === 'function') ack({ ok: false, error: 'Room not found.' });
          return;
        }
        socket.emit('room-state', state);
        if (typeof ack === 'function') ack({ ok: true, state });
      } catch (err) {
        if (typeof ack === 'function') ack({ ok: false, error: err?.message || 'Failed to load room.' });
      }
    });

    onCommand('add-to-queue', async ({ roomId, trackId } = {}, ack) => {
      try {
        const state = await getRoomState(roomId);
        if (!state) {
          if (typeof ack === 'function') ack({ ok: false, error: 'Room not found.' });
          return;
        }
        const track = await resolveTrackById(trackId);
        if (!track) {
          if (typeof ack === 'function') ack({ ok: false, error: 'Track not found.' });
          return;
        }
        const queue = await addToQueue({ roomId, track, user: socket.user });
        io.to(roomId).emit('queue-updated', { roomId, queue });
        if (typeof ack === 'function') ack({ ok: true, queue });
      } catch (err) {
        if (typeof ack === 'function') ack({ ok: false, error: err.message });
      }
    });

    onCommand('remove-from-queue', async ({ roomId, itemId } = {}, ack) => {
      const state = await getRoomState(roomId);
      if (!state) return;
      const targetItem = state.queue.find((q) => q.itemId === itemId);
      const isOwner = targetItem && targetItem.addedBy === socket.user.userId;
      if (!hasRoomControl(state.room, socket.user.userId) && !isOwner) {
        socket.emit('connection-error', { message: 'Only the host, co-host, or the person who added this song can remove it.' });
        if (typeof ack === 'function') ack({ ok: false, error: 'Permission required.' });
        return;
      }
      const queue = await removeFromQueue({ roomId, itemId });
      io.to(roomId).emit('queue-updated', { roomId, queue });
      if (typeof ack === 'function') ack({ ok: true, queue });
    });

    onCommand('request-play', async ({ roomId, trackId } = {}, ack) => {
      try {
        if (!isValidRoomId(roomId) || !socket.activeRooms.has(roomId)) {
          if (typeof ack === 'function') ack({ ok: false, error: 'Not in room.' });
          return;
        }
        const track = await resolveTrackById(trackId);
        if (!track) {
          if (typeof ack === 'function') ack({ ok: false, error: 'Track not found.' });
          return;
        }
        const list = roomRequests.get(roomId) || [];
        const duplicate = list.find(
          (r) => r.track.id === track.id && r.requestedBy === socket.user.userId
        );
        if (duplicate) {
          if (typeof ack === 'function') ack({ ok: true, requests: list });
          return;
        }
        const reqItem = {
          requestId: `req_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          track,
          requestedBy: socket.user.userId,
          requestedByName: socket.user.displayName,
          timestamp: Date.now(),
        };
        const updated = [...list.slice(-19), reqItem];
        roomRequests.set(roomId, updated);
        io.to(roomId).emit('song-requests-updated', { roomId, requests: updated });
        if (typeof ack === 'function') ack({ ok: true, request: reqItem });
      } catch (err) {
        if (typeof ack === 'function') ack({ ok: false, error: err.message });
      }
    });

    onCommand('host-respond-request', async ({ roomId, requestId, approve } = {}, ack) => {
      const state = await getRoomState(roomId, resolveTrackById);
      if (!state) return;
      if (!hasRoomControl(state.room, socket.user.userId)) {
        if (typeof ack === 'function') ack({ ok: false, error: 'Host or co-host permission required.' });
        return;
      }
      const list = roomRequests.get(roomId) || [];
      const reqItem = list.find((r) => r.requestId === requestId);
      const remaining = list.filter((r) => r.requestId !== requestId);
      roomRequests.set(roomId, remaining);
      io.to(roomId).emit('song-requests-updated', { roomId, requests: remaining });

      if (approve && reqItem) {
        const updated = await updatePlayback(
          roomId,
          {
            status: 'playing',
            trackId: reqItem.track.id,
            position: 0,
            startedAt: Date.now() + PLAYBACK_LEAD_MS,
          },
          reqItem.track
        );
        io.to(roomId).emit('track-changed', {
          roomId,
          track: reqItem.track,
          playback: updated.playback,
        });
        io.to(roomId).emit('playback-updated', {
          roomId,
          playback: updated.playback,
          currentTrack: reqItem.track,
          serverTime: Date.now(),
        });
      }
      if (typeof ack === 'function') ack({ ok: true });
    });

    onCommand('reorder-queue', async ({ roomId, orderedItemIds } = {}, ack) => {
      const state = await getRoomState(roomId);
      if (!state) return;
      if (!hasRoomControl(state.room, socket.user.userId)) {
        socket.emit('connection-error', { message: 'Only the host or co-host can reorder the queue.' });
        if (typeof ack === 'function') ack({ ok: false, error: 'Host permission required.' });
        return;
      }
      const queue = await reorderQueue({ roomId, orderedItemIds });
      io.to(roomId).emit('queue-updated', { roomId, queue });
      if (typeof ack === 'function') ack({ ok: true, queue });
    });

    onCommand('host-play', async ({ roomId, trackId, position } = {}, ack) => {
      const state = await getRoomState(roomId, resolveTrackById);
      if (!state) return;
      if (!hasRoomControl(state.room, socket.user.userId)) {
        socket.emit('connection-error', { message: 'Only the host or co-host can control playback.' });
        if (typeof ack === 'function') ack({ ok: false, error: 'Host permission required.' });
        return;
      }

      let nextTrack = state.currentTrack;
      let targetTrackId = state.room.playback?.trackId || null;

      if (trackId && trackId !== targetTrackId) {
        const resolved = await resolveTrackById(trackId);
        if (!resolved) {
          if (typeof ack === 'function') ack({ ok: false, error: 'Track not found.' });
          return;
        }
        nextTrack = resolved;
        targetTrackId = resolved.id;
      }

      if (!targetTrackId) {
        // Auto-pop first item from queue if nothing is loaded
        const { nextItem, queue } = await popNextFromQueue(roomId);
        if (nextItem) {
          nextTrack = nextItem.track;
          targetTrackId = nextItem.track.id;
          io.to(roomId).emit('queue-updated', { roomId, queue });
        }
      }

      if (!targetTrackId) {
        if (typeof ack === 'function') ack({ ok: false, error: 'No track selected or in queue.' });
        return;
      }

      const startPos = typeof position === 'number'
        ? Math.max(0, position)
        : (trackId && trackId !== state.room.playback?.trackId ? 0 : (state.room.playback?.position || 0));

      const startedAt = Date.now() + PLAYBACK_LEAD_MS;
      const updated = await updatePlayback(
        roomId,
        {
          status: 'playing',
          trackId: targetTrackId,
          position: startPos,
          startedAt,
        },
        nextTrack
      );

      if (trackId && trackId !== state.room.playback?.trackId) {
        io.to(roomId).emit('track-changed', { roomId, track: nextTrack, playback: updated.playback });
      }
      io.to(roomId).emit('playback-updated', {
        roomId,
        playback: updated.playback,
        currentTrack: nextTrack,
        serverTime: Date.now(),
      });
      if (typeof ack === 'function') ack({ ok: true, playback: updated.playback });
    });

    onCommand('host-pause', async ({ roomId, position } = {}, ack) => {
      const state = await getRoomState(roomId, resolveTrackById);
      if (!state) return;
      if (!hasRoomControl(state.room, socket.user.userId)) {
        socket.emit('connection-error', { message: 'Only the host or co-host can pause playback.' });
        if (typeof ack === 'function') ack({ ok: false, error: 'Host permission required.' });
        return;
      }

      const currentPos = typeof position === 'number'
        ? Math.max(0, position)
        : computeServerPosition(state.room.playback);

      const updated = await updatePlayback(roomId, {
        status: 'paused',
        position: currentPos,
        startedAt: 0,
      });

      io.to(roomId).emit('playback-updated', {
        roomId,
        playback: updated.playback,
        currentTrack: state.currentTrack,
        serverTime: Date.now(),
      });
      if (typeof ack === 'function') ack({ ok: true, playback: updated.playback });
    });

    onCommand('host-seek', async ({ roomId, position } = {}, ack) => {
      const state = await getRoomState(roomId, resolveTrackById);
      if (!state) return;
      if (!hasRoomControl(state.room, socket.user.userId)) {
        socket.emit('connection-error', { message: 'Only the host or co-host can seek.' });
        if (typeof ack === 'function') ack({ ok: false, error: 'Host permission required.' });
        return;
      }

      const targetPos = Math.max(0, Number(position) || 0);
      const isPlaying = state.room.playback?.status === 'playing';
      const updated = await updatePlayback(roomId, {
        position: targetPos,
        startedAt: isPlaying ? Date.now() : 0,
      });

      io.to(roomId).emit('playback-updated', {
        roomId,
        playback: updated.playback,
        currentTrack: state.currentTrack,
        serverTime: Date.now(),
      });
      if (typeof ack === 'function') ack({ ok: true, playback: updated.playback });
    });

    onCommand('host-next', async ({ roomId, autoAdvance = false, revision } = {}, ack) => {
      const state = await getRoomState(roomId, resolveTrackById);
      if (!state) return;
      if (!hasRoomControl(state.room, socket.user.userId)) {
        socket.emit('connection-error', { message: 'Only the host or co-host can skip tracks.' });
        if (typeof ack === 'function') ack({ ok: false, error: 'Host permission required.' });
        return;
      }

      if (autoAdvance && revision != null && revision !== state.room.playback.revision) {
        if (typeof ack === 'function') ack({ ok: true });
        return;
      }
      if (state.currentTrack?.id) {
        recordRoomTrack(roomId, state.currentTrack.id);
        pushRoomHistory(roomId, state.currentTrack);
      }

      const { nextItem, queue } = await popNextFromQueue(roomId);
      let nextTrack = nextItem?.track || null;

      // Play a related track if queue is empty when user clicks Next OR when Auto-DJ is enabled
      if (!nextTrack && (!autoAdvance || state.room.autoDj)) {
        const excludeIds = [
          ...(roomRecentTracks.get(roomId) || []),
          ...(state.currentTrack ? [state.currentTrack.id] : []),
        ];
        nextTrack = await fetchAutoDjTrack({
          vibe: state.room.vibe || 'Hindi Bollywood',
          currentTrack: state.currentTrack,
          excludeIds,
        });
      }

      if (!nextTrack) {
        const updated = await updatePlayback(roomId, {
          status: 'paused',
          position: 0,
          startedAt: 0,
        });
        io.to(roomId).emit('playback-updated', {
          roomId,
          playback: updated.playback,
          currentTrack: state.currentTrack,
          serverTime: Date.now(),
        });
        if (typeof ack === 'function') ack({ ok: true, emptyQueue: true });
        return;
      }
      recordRoomTrack(roomId, nextTrack.id);
      const updated = await updatePlayback(
        roomId,
        {
          status: 'playing',
          trackId: nextTrack.id,
          position: 0,
          startedAt: Date.now() + PLAYBACK_LEAD_MS,
        },
        nextTrack
      );

      io.to(roomId).emit('queue-updated', { roomId, queue });
      io.to(roomId).emit('track-changed', { roomId, track: nextTrack, playback: updated.playback });
      io.to(roomId).emit('playback-updated', {
        roomId,
        playback: updated.playback,
        currentTrack: nextTrack,
        serverTime: Date.now(),
      });
      if (typeof ack === 'function') ack({ ok: true, track: nextTrack });
    });

    onCommand('host-prev', async ({ roomId } = {}, ack) => {
      try {
        const state = await getRoomState(roomId, resolveTrackById);
        if (!state) return;
        if (!hasRoomControl(state.room, socket.user.userId)) {
          if (typeof ack === 'function') ack({ ok: false, error: 'Host or co-host permission required.' });
          return;
        }
        const history = roomHistory.get(roomId) || [];
        const prevTrack = history.pop();
        roomHistory.set(roomId, history);

        const targetTrack = prevTrack || state.currentTrack;
        if (!targetTrack) {
          if (typeof ack === 'function') ack({ ok: false, error: 'No previous track.' });
          return;
        }
        const updated = await updatePlayback(
          roomId,
          {
            status: 'playing',
            trackId: targetTrack.id,
            position: 0,
            startedAt: Date.now() + PLAYBACK_LEAD_MS,
          },
          targetTrack
        );
        io.to(roomId).emit('track-changed', { roomId, track: targetTrack, playback: updated.playback });
        io.to(roomId).emit('playback-updated', {
          roomId,
          playback: updated.playback,
          currentTrack: targetTrack,
          serverTime: Date.now(),
        });
        if (typeof ack === 'function') ack({ ok: true, track: targetTrack });
      } catch (err) {
        if (typeof ack === 'function') ack({ ok: false, error: err?.message || 'Failed' });
      }
    });

    onCommand('host-close-room', async ({ roomId } = {}, ack) => {
      const state = await getRoomState(roomId);
      if (!state) return;
      if (state.room.hostId !== socket.user.userId) {
        if (typeof ack === 'function') ack({ ok: false, error: 'Host permission required.' });
        return;
      }
      await closeRoom(roomId);
      purgeRoomEphemeralState([roomId]);
      io.to(roomId).emit('room-closed', { roomId });
      io.emit('rooms-updated');
      if (typeof ack === 'function') ack({ ok: true });
    });

    onCommand('host-set-cohost', async ({ roomId, targetUserId, enabled } = {}, ack) => {
      const state = await getRoomState(roomId);
      if (!state) return;
      if (state.room.hostId !== socket.user.userId) {
        if (typeof ack === 'function') ack({ ok: false, error: 'Only the primary host can manage co-hosts.' });
        return;
      }
      if (!targetUserId || targetUserId === state.room.hostId) {
        if (typeof ack === 'function') ack({ ok: false, error: 'Invalid target user.' });
        return;
      }
      const coHostIds = await setCoHost(roomId, targetUserId, Boolean(enabled));
      io.to(roomId).emit('room-roles-updated', {
        roomId,
        hostId: state.room.hostId,
        coHostIds,
      });
      if (typeof ack === 'function') ack({ ok: true, coHostIds });
    });

    onCommand('host-transfer', async ({ roomId, newHostId } = {}, ack) => {
      const state = await getRoomState(roomId);
      if (!state) return;
      if (state.room.hostId !== socket.user.userId) {
        if (typeof ack === 'function') ack({ ok: false, error: 'Only the primary host can transfer host.' });
        return;
      }
      if (!newHostId || newHostId === state.room.hostId) {
        if (typeof ack === 'function') ack({ ok: false, error: 'Invalid new host.' });
        return;
      }
      const roles = await transferHost(roomId, newHostId);
      if (!roles) return;
      io.to(roomId).emit('room-roles-updated', {
        roomId,
        hostId: roles.hostId,
        coHostIds: roles.coHostIds,
      });
      if (typeof ack === 'function') ack({ ok: true, ...roles });
    });

    onCommand('host-update-settings', async ({ roomId, autoDj, vibe } = {}, ack) => {
      const state = await getRoomState(roomId);
      if (!state) return;
      if (!hasRoomControl(state.room, socket.user.userId)) {
        if (typeof ack === 'function') ack({ ok: false, error: 'Host or co-host permission required.' });
        return;
      }
      const settings = await updateRoomSettings(roomId, { autoDj, vibe });
      if (!settings) return;
      io.to(roomId).emit('room-settings-updated', { roomId, ...settings });
      if (typeof ack === 'function') ack({ ok: true, ...settings });
    });

    onCommand('host-kick', async ({ roomId, targetUserId } = {}, ack) => {
      try {
        const state = await getRoomState(roomId);
        if (!state) return;
        if (state.room.hostId !== socket.user.userId) {
          if (typeof ack === 'function') ack({ ok: false, error: 'Only the primary host can remove listeners.' });
          return;
        }
        if (!targetUserId || targetUserId === state.room.hostId) {
          if (typeof ack === 'function') ack({ ok: false, error: 'Invalid target listener.' });
          return;
        }
        await setListenerConnected(roomId, targetUserId, false);
        await setCoHost(roomId, targetUserId, false);
        const socketsInRoom = await io.in(roomId).fetchSockets();
        for (const s of socketsInRoom) {
          if (s.user?.userId === targetUserId) {
            s.emit('kicked-from-room', { roomId });
            s.leave(roomId);
            s.activeRooms?.delete(roomId);
          }
        }
        const updatedState = await getRoomState(roomId, resolveTrackById);
        if (updatedState) {
          io.to(roomId).emit('listener-left', {
            roomId,
            userId: targetUserId,
            displayName: 'Listener',
            listeners: updatedState.listeners,
          });
        }
        if (typeof ack === 'function') ack({ ok: true });
      } catch (err) {
        if (typeof ack === 'function') ack({ ok: false, error: err?.message || 'Kick failed.' });
      }
    });

    onCommand('room-chat', ({ roomId, text } = {}, ack) => {
      if (!isValidRoomId(roomId) || !socket.activeRooms.has(roomId)) {
        if (typeof ack === 'function') ack({ ok: false, error: 'Not in room.' });
        return;
      }
      const clean = String(text || '').trim().slice(0, 300);
      if (!clean) {
        if (typeof ack === 'function') ack({ ok: false, error: 'Empty message.' });
        return;
      }
      const msg = {
        id: `msg_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        roomId,
        userId: socket.user.userId,
        displayName: socket.user.displayName,
        avatar: socket.user.avatar,
        text: clean,
        timestamp: Date.now(),
      };
      const existingMsgs = roomMessages.get(roomId) || [];
      roomMessages.set(roomId, [...existingMsgs.slice(-49), msg]);
      io.to(roomId).emit('room-chat-message', msg);
      if (typeof ack === 'function') ack({ ok: true, message: msg });
    });

    onCommand('room-reaction', ({ roomId, emoji } = {}) => {
      if (!isValidRoomId(roomId) || !socket.activeRooms.has(roomId)) return;
      const allowed = new Set(['🔥', '❤️', '🎵', '👏', '🎉', '😍']);
      if (!allowed.has(emoji)) return;
      io.to(roomId).emit('room-reaction', {
        id: `rx_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        roomId,
        userId: socket.user.userId,
        displayName: socket.user.displayName,
        emoji,
        timestamp: Date.now(),
      });
    });

    socket.on('disconnect', async () => {
      try {
        for (const roomId of socket.activeRooms) {
          await setListenerConnected(roomId, socket.user.userId, false);
          const state = await getRoomState(roomId, resolveTrackById);
          if (state) {
            io.to(roomId).emit('listener-left', {
              roomId,
              userId: socket.user.userId,
              displayName: socket.user.displayName,
              listeners: state.listeners,
            });
          }
        }
      } catch (err) {
        console.error('[Socket disconnect]', err?.message || err);
      }
    });
  });
}
