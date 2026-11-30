import mongoose from 'mongoose';
import { nanoid } from 'nanoid';
import { usePersistentStore } from '../config/db.js';
import { UserModel } from '../models/User.js';
import { RoomModel } from '../models/Room.js';
import { QueueItemModel } from '../models/QueueItem.js';
import { ListenerModel } from '../models/Listener.js';
import { createRoomId, createUserId, hashToken, signSessionToken } from '../utils/tokens.js';

// In-memory fallback store when MONGODB_URI is not configured
const mem = {
  users: new Map(),
  rooms: new Map(),
  queues: new Map(), // roomId -> array of QueueItem
  listeners: new Map(), // roomId -> Map(userId -> Listener)
};

export async function createOrUpdateGuestSession(displayName, existingUser = null) {
  const cleanName = (displayName || 'Listener').trim().slice(0, 40) || 'Listener';
  const userId = existingUser?.userId || createUserId();
  const avatar = cleanName.slice(0, 2).toUpperCase();
  const token = signSessionToken({ userId, displayName: cleanName, iat: Date.now() });
  const sessionTokenHash = hashToken(token);

  if (usePersistentStore()) {
    await UserModel.findOneAndUpdate(
      { userId },
      { userId, username: cleanName, avatar, sessionTokenHash, lastSeenAt: new Date() },
      { upsert: true, new: true }
    );
  } else {
    mem.users.set(userId, {
      ...mem.users.get(userId),
      userId,
      username: cleanName,
      avatar,
      sessionTokenHash,
      lastSeenAt: new Date(),
    });
  }

  return { userId, displayName: cleanName, avatar, token };
}

export async function createRoom({ name, isPrivate = false, hostUser, initialTrack = null }) {
  const roomId = createRoomId();
  const cleanName = (name || `${hostUser.displayName}'s Lounge`).trim().slice(0, 80);
  const now = new Date();

  const roomDoc = {
    roomId,
    name: cleanName,
    hostId: hostUser.userId,
    coHostIds: [],
    isPrivate: Boolean(isPrivate),
    autoDj: false,
    vibe: 'Hindi Bollywood',
    currentTrackId: initialTrack ? initialTrack.id : null,
    currentTrack: initialTrack || null,
    playback: {
      status: 'paused',
      trackId: initialTrack ? initialTrack.id : null,
      position: 0,
      startedAt: 0,
      revision: 1,
    },
    isActive: true,
    createdAt: now,
    updatedAt: now,
  };

  if (usePersistentStore()) {
    await RoomModel.create({
      roomId: roomDoc.roomId,
      name: roomDoc.name,
      hostId: roomDoc.hostId,
      coHostIds: roomDoc.coHostIds,
      isPrivate: roomDoc.isPrivate,
      autoDj: roomDoc.autoDj,
      vibe: roomDoc.vibe,
      currentTrackId: roomDoc.currentTrackId,
      playback: roomDoc.playback,
      isActive: true,
    });
    await ListenerModel.findOneAndUpdate(
      { roomId, userId: hostUser.userId },
      {
        roomId,
        userId: hostUser.userId,
        displayName: hostUser.displayName,
        avatar: hostUser.avatar || hostUser.displayName.slice(0, 2).toUpperCase(),
        isConnected: true,
        joinedAt: now,
      },
      { upsert: true }
    );
  } else {
    mem.rooms.set(roomId, roomDoc);
    mem.queues.set(roomId, []);
    const lMap = new Map();
    lMap.set(hostUser.userId, {
      roomId,
      userId: hostUser.userId,
      displayName: hostUser.displayName,
      avatar: hostUser.avatar || hostUser.displayName.slice(0, 2).toUpperCase(),
      isConnected: true,
      joinedAt: now,
    });
    mem.listeners.set(roomId, lMap);
  }

  return getRoomState(roomId);
}

export async function listPublicRooms() {
  if (usePersistentStore()) {
    const rooms = await RoomModel.find({ isActive: true, isPrivate: false })
      .sort({ updatedAt: -1 })
      .limit(20)
      .lean();
    const results = [];
    for (const r of rooms) {
      const count = await ListenerModel.countDocuments({ roomId: r.roomId, isConnected: true });
      results.push({ ...r, listenerCount: count });
    }
    return results;
  }

  const results = [];
  for (const r of mem.rooms.values()) {
    if (r.isActive && !r.isPrivate) {
      const lMap = mem.listeners.get(r.roomId);
      const count = lMap ? Array.from(lMap.values()).filter((l) => l.isConnected).length : 0;
      results.push({ ...r, listenerCount: count });
    }
  }
  return results.sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt));
}

export async function getRoomState(roomId, trackResolver = null) {
  let room;
  let queue;
  let listeners;

  if (usePersistentStore()) {
    room = await RoomModel.findOne({ roomId, isActive: true }).lean();
    if (!room) return null;
    queue = await QueueItemModel.find({ roomId }).sort({ position: 1 }).lean();
    listeners = await ListenerModel.find({ roomId }).sort({ joinedAt: 1 }).lean();
  } else {
    room = mem.rooms.get(roomId);
    if (!room || !room.isActive) return null;
    queue = [...(mem.queues.get(roomId) || [])].sort((a, b) => a.position - b.position);
    const lMap = mem.listeners.get(roomId);
    listeners = lMap ? Array.from(lMap.values()) : [];
  }

  let currentTrack = room.currentTrack || null;
  if (!currentTrack && room.playback?.trackId && trackResolver) {
    currentTrack = await trackResolver(room.playback.trackId);
  }

  return {
    room: {
      roomId: room.roomId,
      name: room.name,
      hostId: room.hostId,
      coHostIds: room.coHostIds || [],
      autoDj: Boolean(room.autoDj),
      vibe: room.vibe || 'Hindi Bollywood',
      isPrivate: room.isPrivate,
      currentTrackId: room.currentTrackId,
      playback: room.playback,
      isActive: room.isActive,
      createdAt: room.createdAt,
      updatedAt: room.updatedAt,
    },
    currentTrack,
    queue,
    listeners,
  };
}

export async function joinRoom({ roomId, user }) {
  const state = await getRoomState(roomId);
  if (!state) return null;

  const now = new Date();
  const listenerData = {
    roomId,
    userId: user.userId,
    displayName: user.displayName,
    avatar: user.avatar || user.displayName.slice(0, 2).toUpperCase(),
    isConnected: true,
    joinedAt: now,
  };

  if (usePersistentStore()) {
    await ListenerModel.findOneAndUpdate(
      { roomId, userId: user.userId },
      listenerData,
      { upsert: true, new: true }
    );
    await RoomModel.updateOne({ roomId }, { updatedAt: now });
  } else {
    let lMap = mem.listeners.get(roomId);
    if (!lMap) {
      lMap = new Map();
      mem.listeners.set(roomId, lMap);
    }
    lMap.set(user.userId, listenerData);
    const r = mem.rooms.get(roomId);
    if (r) r.updatedAt = now;
  }

  return getRoomState(roomId);
}

export async function setListenerConnected(roomId, userId, isConnected) {
  if (usePersistentStore()) {
    await ListenerModel.updateOne({ roomId, userId }, { isConnected });
  } else {
    const lMap = mem.listeners.get(roomId);
    const listener = lMap?.get(userId);
    if (listener) {
      listener.isConnected = isConnected;
    }
  }
}

export async function addToQueue({ roomId, track, user }) {
  const itemId = `qi_${nanoid(10)}`;

  if (usePersistentStore()) {
    const existing = await QueueItemModel.findOne({ roomId, trackId: track.id }).lean();
    if (existing) {
      return QueueItemModel.find({ roomId }).sort({ position: 1 }).lean();
    }
    const session = await mongoose.startSession();
    try {
      await session.withTransaction(async () => {
        const last = await QueueItemModel.findOne({ roomId })
          .sort({ position: -1 })
          .session(session)
          .lean();
        const nextPos = last ? last.position + 1 : 0;
        await QueueItemModel.create(
          [
            {
              itemId,
              roomId,
              trackId: track.id,
              track,
              addedBy: user.userId,
              addedByName: user.displayName,
              position: nextPos,
            },
          ],
          { session }
        );
        await RoomModel.updateOne({ roomId }, { updatedAt: new Date() }, { session });
      });
    } finally {
      await session.endSession();
    }
    return QueueItemModel.find({ roomId }).sort({ position: 1 }).lean();
  }

  const queue = mem.queues.get(roomId) || [];
  if (queue.some((q) => q.trackId === track.id || q.track?.id === track.id)) {
    return [...queue].sort((a, b) => a.position - b.position);
  }
  const nextPos = queue.length > 0 ? Math.max(...queue.map((q) => q.position)) + 1 : 0;
  queue.push({
    itemId,
    roomId,
    trackId: track.id,
    track,
    addedBy: user.userId,
    addedByName: user.displayName,
    position: nextPos,
    createdAt: new Date(),
  });
  mem.queues.set(roomId, queue);
  const r = mem.rooms.get(roomId);
  if (r) r.updatedAt = new Date();
  return [...queue].sort((a, b) => a.position - b.position);
}

export async function removeFromQueue({ roomId, itemId }) {
  if (usePersistentStore()) {
    const session = await mongoose.startSession();
    try {
      await session.withTransaction(async () => {
        await QueueItemModel.deleteOne({ roomId, itemId }, { session });
        const remaining = await QueueItemModel.find({ roomId })
          .sort({ position: 1 })
          .session(session);
        for (let i = 0; i < remaining.length; i++) {
          if (remaining[i].position !== i) {
            remaining[i].position = i;
            await remaining[i].save({ session });
          }
        }
      });
    } finally {
      await session.endSession();
    }
    return QueueItemModel.find({ roomId }).sort({ position: 1 }).lean();
  }

  const queue = (mem.queues.get(roomId) || []).filter((q) => q.itemId !== itemId);
  queue.forEach((item, idx) => {
    item.position = idx;
  });
  mem.queues.set(roomId, queue);
  return [...queue];
}

export async function reorderQueue({ roomId, orderedItemIds }) {
  if (!Array.isArray(orderedItemIds)) return null;

  if (usePersistentStore()) {
    const session = await mongoose.startSession();
    try {
      await session.withTransaction(async () => {
        const items = await QueueItemModel.find({ roomId }).session(session);
        const byId = new Map(items.map((i) => [i.itemId, i]));
        let pos = 0;
        for (const id of orderedItemIds) {
          const item = byId.get(id);
          if (item) {
            item.position = pos++;
            await item.save({ session });
            byId.delete(id);
          }
        }
        for (const leftover of byId.values()) {
          leftover.position = pos++;
          await leftover.save({ session });
        }
      });
    } finally {
      await session.endSession();
    }
    return QueueItemModel.find({ roomId }).sort({ position: 1 }).lean();
  }

  const queue = mem.queues.get(roomId) || [];
  const byId = new Map(queue.map((i) => [i.itemId, i]));
  const reordered = [];
  let pos = 0;
  for (const id of orderedItemIds) {
    const item = byId.get(id);
    if (item) {
      reordered.push({ ...item, position: pos++ });
      byId.delete(id);
    }
  }
  for (const leftover of byId.values()) {
    reordered.push({ ...leftover, position: pos++ });
  }
  mem.queues.set(roomId, reordered);
  return reordered;
}

export async function updatePlayback(roomId, playbackPatch, currentTrack = undefined) {
  if (usePersistentStore()) {
    const fields = {};
    for (const key of ['status', 'trackId', 'position', 'startedAt']) {
      if (playbackPatch[key] !== undefined) fields[`playback.${key}`] = playbackPatch[key];
    }
    if (playbackPatch.trackId !== undefined) fields.currentTrackId = playbackPatch.trackId;
    const room = await RoomModel.findOneAndUpdate(
      { roomId, isActive: true },
      { $set: fields, $inc: { 'playback.revision': 1 } },
      { new: true }
    ).lean();
    return room ? { playback: room.playback, currentTrack } : null;
  }

  const room = mem.rooms.get(roomId);
  if (!room || !room.isActive) return null;
  room.playback = {
    status: playbackPatch.status ?? room.playback.status,
    trackId: playbackPatch.trackId !== undefined ? playbackPatch.trackId : room.playback.trackId,
    position: playbackPatch.position ?? room.playback.position,
    startedAt: playbackPatch.startedAt ?? room.playback.startedAt,
    revision: (room.playback.revision || 0) + 1,
  };
  if (playbackPatch.trackId !== undefined) {
    room.currentTrackId = playbackPatch.trackId;
  }
  if (currentTrack !== undefined) {
    room.currentTrack = currentTrack;
  }
  room.updatedAt = new Date();
  return { playback: room.playback, currentTrack: room.currentTrack };
}

export async function popNextFromQueue(roomId) {
  if (usePersistentStore()) {
    const first = await QueueItemModel.findOne({ roomId }).sort({ position: 1 }).lean();
    if (!first) return { nextItem: null, queue: [] };
    const queue = await removeFromQueue({ roomId, itemId: first.itemId });
    return { nextItem: first, queue };
  }

  const queue = [...(mem.queues.get(roomId) || [])].sort((a, b) => a.position - b.position);
  if (queue.length === 0) return { nextItem: null, queue: [] };
  const [first, ...rest] = queue;
  rest.forEach((item, idx) => {
    item.position = idx;
  });
  mem.queues.set(roomId, rest);
  return { nextItem: first, queue: rest };
}

export async function closeRoom(roomId) {
  if (usePersistentStore()) {
    await RoomModel.updateOne({ roomId }, { isActive: false, updatedAt: new Date() });
  } else {
    mem.rooms.delete(roomId);
    mem.queues.delete(roomId);
    mem.listeners.delete(roomId);
  }
}

export async function cleanupStaleRooms(maxAgeMs = 1000 * 60 * 60 * 12) {
  const cutoff = new Date(Date.now() - maxAgeMs);
  const deactivatedIds = [];
  if (usePersistentStore()) {
    const stale = await RoomModel.find(
      { isActive: true, updatedAt: { $lt: cutoff } },
      { roomId: 1 }
    ).lean();
    for (const r of stale) deactivatedIds.push(r.roomId);
    if (deactivatedIds.length > 0) {
      await RoomModel.updateMany(
        { roomId: { $in: deactivatedIds } },
        { isActive: false }
      );
    }
  } else {
    for (const room of mem.rooms.values()) {
      if (room.isActive && room.updatedAt < cutoff) {
        mem.rooms.delete(room.roomId);
        deactivatedIds.push(room.roomId);
        mem.queues.delete(room.roomId);
        mem.listeners.delete(room.roomId);
      }
    }
  }
  return deactivatedIds;
}

export async function setCoHost(roomId, targetUserId, enabled) {
  if (usePersistentStore()) {
    const update = enabled
      ? { $addToSet: { coHostIds: targetUserId }, $set: { updatedAt: new Date() } }
      : { $pull: { coHostIds: targetUserId }, $set: { updatedAt: new Date() } };
    const room = await RoomModel.findOneAndUpdate({ roomId, isActive: true }, update, { new: true }).lean();
    return room?.coHostIds || [];
  }
  const room = mem.rooms.get(roomId);
  if (!room) return [];
  const set = new Set(room.coHostIds || []);
  if (enabled) set.add(targetUserId);
  else set.delete(targetUserId);
  room.coHostIds = Array.from(set);
  room.updatedAt = new Date();
  return room.coHostIds;
}

export async function transferHost(roomId, newHostId) {
  if (usePersistentStore()) {
    const room = await RoomModel.findOneAndUpdate(
      { roomId, isActive: true },
      { $set: { hostId: newHostId, updatedAt: new Date() }, $pull: { coHostIds: newHostId } },
      { new: true }
    ).lean();
    return room ? { hostId: room.hostId, coHostIds: room.coHostIds || [] } : null;
  }
  const room = mem.rooms.get(roomId);
  if (!room) return null;
  room.hostId = newHostId;
  room.coHostIds = (room.coHostIds || []).filter((id) => id !== newHostId);
  room.updatedAt = new Date();
  return { hostId: room.hostId, coHostIds: room.coHostIds };
}

export async function updateRoomSettings(roomId, { autoDj, vibe } = {}) {
  const patch = { updatedAt: new Date() };
  if (typeof autoDj === 'boolean') patch.autoDj = autoDj;
  if (typeof vibe === 'string' && vibe.trim()) patch.vibe = vibe.trim().slice(0, 60);

  if (usePersistentStore()) {
    const room = await RoomModel.findOneAndUpdate(
      { roomId, isActive: true },
      { $set: patch },
      { new: true }
    ).lean();
    return room ? { autoDj: Boolean(room.autoDj), vibe: room.vibe || 'Hindi Bollywood' } : null;
  }
  const room = mem.rooms.get(roomId);
  if (!room) return null;
  if (patch.autoDj !== undefined) room.autoDj = patch.autoDj;
  if (patch.vibe !== undefined) room.vibe = patch.vibe;
  room.updatedAt = patch.updatedAt;
  return { autoDj: Boolean(room.autoDj), vibe: room.vibe || 'Hindi Bollywood' };
}

export async function getUserLibrary(userId) {
  if (!userId) return { favourites: [], playlists: [] };
  if (usePersistentStore()) {
    const user = await UserModel.findOne({ userId }).lean();
    return {
      favourites: Array.isArray(user?.favourites) ? user.favourites : [],
      playlists: Array.isArray(user?.playlists) ? user.playlists : [],
    };
  }
  const user = mem.users.get(userId);
  return {
    favourites: Array.isArray(user?.favourites) ? user.favourites : [],
    playlists: Array.isArray(user?.playlists) ? user.playlists : [],
  };
}

export async function saveUserLibrary(userId, { favourites, playlists }) {
  if (!userId) return { favourites: [], playlists: [] };
  const safeFavs = Array.isArray(favourites) ? favourites.slice(0, 200) : [];
  const safePlaylists = Array.isArray(playlists) ? playlists.slice(0, 50) : [];

  if (usePersistentStore()) {
    await UserModel.findOneAndUpdate(
      { userId },
      {
        $set: { favourites: safeFavs, playlists: safePlaylists, lastSeenAt: new Date() },
        $setOnInsert: { username: 'Listener', sessionTokenHash: 'synced' },
      },
      { upsert: true }
    );
  } else {
    const existing = mem.users.get(userId) || { userId, username: 'Listener' };
    existing.favourites = safeFavs;
    existing.playlists = safePlaylists;
    existing.lastSeenAt = new Date();
    mem.users.set(userId, existing);
  }
  return { favourites: safeFavs, playlists: safePlaylists };
}
