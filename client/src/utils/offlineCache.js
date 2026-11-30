import { resolveMediaUrl } from '../services/api.js';

const OFFLINE_META_KEY = 'together_offline_tracks_v1';
const CACHE_NAME = 'together-offline-audio-v1';

export function getOfflineTracks() {
  try {
    const raw = JSON.parse(localStorage.getItem(OFFLINE_META_KEY) || '[]');
    return Array.isArray(raw) ? raw : [];
  } catch {
    return [];
  }
}

function saveOfflineTracksMeta(list) {
  localStorage.setItem(OFFLINE_META_KEY, JSON.stringify(list));
}

export function isTrackCachedOffline(trackId) {
  return getOfflineTracks().some((t) => t.id === trackId);
}

export async function cacheTrackOffline(track) {
  if (!track || !track.id) return false;
  const fallbackStream = `/api/music/fallback-stream/${encodeURIComponent(track.id)}`;
  const targetUrl =
    track.provider === 'fallback' || track.streamUrl?.startsWith('/api/music/fallback-stream/')
      ? resolveMediaUrl(track.streamUrl || fallbackStream)
      : track.streamUrl
        ? resolveMediaUrl(track.streamUrl)
        : resolveMediaUrl(fallbackStream);

  if (typeof caches !== 'undefined' && targetUrl) {
    try {
      const cache = await caches.open(CACHE_NAME);
      const res = await fetch(targetUrl);
      if (res.ok) {
        await cache.put(targetUrl, res.clone());
      }
    } catch {
      // ignore cache write failure
    }
  }

  const existing = getOfflineTracks();
  if (!existing.some((t) => t.id === track.id)) {
    const next = [{ ...track, offlineUrl: targetUrl }, ...existing].slice(0, 50);
    saveOfflineTracksMeta(next);
  }
  return true;
}

export async function removeOfflineTrack(trackId) {
  const existing = getOfflineTracks();
  const target = existing.find((t) => t.id === trackId);
  if (target?.offlineUrl && typeof caches !== 'undefined') {
    try {
      const cache = await caches.open(CACHE_NAME);
      await cache.delete(target.offlineUrl);
    } catch {
      // ignore
    }
  }
  const next = existing.filter((t) => t.id !== trackId);
  saveOfflineTracksMeta(next);
  return next;
}

export async function getOfflineAudioObjectUrl(url) {
  if (typeof caches === 'undefined' || !url) return null;
  try {
    const cache = await caches.open(CACHE_NAME);
    const match = await cache.match(url);
    if (!match) return null;
    const blob = await match.blob();
    return URL.createObjectURL(blob);
  } catch {
    return null;
  }
}

export async function cacheDefaultOfflinePack() {
  const results = [];
  for (let i = 1; i <= 8; i++) {
    const id = `fallback-${i}`;
    try {
      const res = await fetch(resolveMediaUrl(`/api/music/track/${id}`));
      if (res.ok) {
        const data = await res.json();
        if (data?.track) {
          await cacheTrackOffline(data.track);
          results.push(data.track);
        }
      }
    } catch {
      // ignore individual failures
    }
  }
  return getOfflineTracks();
}
