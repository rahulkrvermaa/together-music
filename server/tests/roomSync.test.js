import test from 'node:test';
import assert from 'node:assert/strict';
import { signSessionToken, verifySessionToken, isValidRoomId } from '../utils/tokens.js';
import {
  createOrUpdateGuestSession,
  createRoom,
  getUserLibrary,
  joinRoom,
  addToQueue,
  removeFromQueue,
  saveUserLibrary,
  setCoHost,
  transferHost,
  updatePlayback,
  updateRoomSettings,
  popNextFromQueue,
} from '../services/roomStore.js';
import { parseSyncedLrc } from '../services/lyricsService.js';
import { parseAiPlaylistJson } from '../services/aiPlaylistService.js';
import { AudiusProvider } from '../providers/AudiusProvider.js';
import { YouTubeProvider } from '../providers/YouTubeProvider.js';
import { getFallbackWavBuffer } from '../providers/fallbackCatalog.js';

const MOCK_TRACK_1 = {
  id: 'audius-track1',
  provider: 'audius',
  providerTrackId: 'track1',
  title: 'Midnight Acoustic',
  artist: 'Aarav',
  album: 'Electronic',
  artworkUrl: 'https://example.com/1.jpg',
  streamUrl: 'https://api.audius.co/v1/tracks/track1/stream?app_name=TOGETHER',
  duration: 180,
  playbackAllowed: true,
};

const MOCK_TRACK_2 = {
  id: 'audius-track2',
  provider: 'audius',
  providerTrackId: 'track2',
  title: 'Highway Chandigarh',
  artist: 'Dilraj',
  album: 'Pop',
  artworkUrl: 'https://example.com/2.jpg',
  streamUrl: 'https://api.audius.co/v1/tracks/track2/stream?app_name=TOGETHER',
  duration: 210,
  playbackAllowed: true,
};

test('Session token signing and verification', () => {
  const token = signSessionToken({ userId: 'usr_123', displayName: 'Aarav' });
  const verified = verifySessionToken(token);
  assert.equal(verified.userId, 'usr_123');
  assert.equal(verified.displayName, 'Aarav');
  assert.equal(verifySessionToken(`${token}tampered`), null);
});

test('Room ID validation', () => {
  assert.equal(isValidRoomId('TG4K9M2P'), true);
  assert.equal(isValidRoomId('bad id!'), false);
  assert.equal(isValidRoomId('ab'), false);
});

test('Room lifecycle, queue, and playback state revisions', async () => {
  const host = await createOrUpdateGuestSession('HostUser');
  const friend = await createOrUpdateGuestSession('FriendUser');

  const created = await createRoom({
    name: 'Late Night Bollywood',
    hostUser: host,
    initialTrack: MOCK_TRACK_1,
  });

  assert.equal(created.room.hostId, host.userId);
  assert.equal(created.listeners.length, 1);

  const joined = await joinRoom({ roomId: created.room.roomId, user: friend });
  assert.equal(joined.listeners.length, 2);

  const queueAfterAdd = await addToQueue({
    roomId: created.room.roomId,
    track: MOCK_TRACK_2,
    user: friend,
  });
  assert.equal(queueAfterAdd.length, 1);
  assert.equal(queueAfterAdd[0].addedByName, 'FriendUser');

  // Duplicate track should not be added twice
  const queueAfterDup = await addToQueue({
    roomId: created.room.roomId,
    track: MOCK_TRACK_2,
    user: host,
  });
  assert.equal(queueAfterDup.length, 1);

  const updated = await updatePlayback(created.room.roomId, {
    status: 'playing',
    position: 12,
    startedAt: Date.now() + 250,
  });
  assert.equal(updated.playback.status, 'playing');
  assert.equal(updated.playback.revision, 2);

  const { nextItem, queue: afterPop } = await popNextFromQueue(created.room.roomId);
  assert.equal(nextItem.track.id, 'audius-track2');
  assert.equal(afterPop.length, 0);

  const q2 = await addToQueue({ roomId: created.room.roomId, track: MOCK_TRACK_2, user: friend });
  const q3 = await removeFromQueue({ roomId: created.room.roomId, itemId: q2[0].itemId });
  assert.equal(q3.length, 0);
});

test('AudiusProvider normalizes tracks with authorized stream URLs', () => {
  const audius = new AudiusProvider();
  const status = audius.getStatus();
  assert.equal(status.available, true);
  assert.equal(status.playbackAllowed, true);

  const track = audius._normalizeTrack({
    id: 'M2l69g9',
    title: 'Midnight Groove',
    genre: 'Electronic',
    duration: 195,
    permalink: '/artist/midnight-groove',
    user: { name: 'Raar' },
    artwork: { '480x480': 'https://example.com/art.jpg' },
  });
  assert.equal(track.id, 'audius-M2l69g9');
  assert.equal(track.provider, 'audius');
  assert.equal(track.playbackAllowed, true);
  assert.ok(track.streamUrl.includes('/tracks/M2l69g9/stream'));
});

test('AudiusProvider automatically falls back to built-in catalog when API is unavailable', async () => {
  const audius = new AudiusProvider();
  audius._fetchJson = async () => {
    throw new Error('Simulated network outage');
  };

  const searchRes = await audius.searchTracks('Hindi');
  assert.equal(searchRes.fallback, true);
  assert.ok(searchRes.tracks.length > 0);
  assert.ok(searchRes.tracks[0].streamUrl.startsWith('/api/music/fallback-stream/'));

  const albumsRes = await audius.getAlbums('Bollywood');
  assert.equal(albumsRes.fallback, true);
  assert.ok(albumsRes.albums.length > 0);

  const artistsRes = await audius.getArtists('Punjabi');
  assert.equal(artistsRes.fallback, true);
  assert.ok(artistsRes.artists.length > 0);

  const recsRes = await audius.getRecommendations({ genre: 'Electronic' });
  assert.equal(recsRes.fallback, true);
  assert.ok(recsRes.tracks.length > 0);

  const wav = getFallbackWavBuffer('fallback-1');
  assert.equal(wav.subarray(0, 4).toString('ascii'), 'RIFF');
  assert.equal(wav.subarray(8, 12).toString('ascii'), 'WAVE');
});

test('YouTubeProvider normalizes video metadata and ISO durations', () => {
  const yt = new YouTubeProvider();
  const track = yt._normalizeVideo(
    {
      id: 'dQw4w9WgXcQ',
      snippet: {
        title: 'Kesariya (Full Song)',
        channelTitle: 'Sony Music India - Topic',
        thumbnails: { high: { url: 'https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg' } },
      },
      contentDetails: { duration: 'PT4M28S' },
    },
    'Hindi'
  );
  assert.equal(track.id, 'yt-dQw4w9WgXcQ');
  assert.equal(track.provider, 'youtube');
  assert.equal(track.providerTrackId, 'dQw4w9WgXcQ');
  assert.equal(track.artist, 'Sony Music India');
  assert.equal(track.duration, 268);
  assert.equal(track.playbackAllowed, true);
});

test('Co-host, host transfer, Auto-DJ settings, cloud library, and LRC parser', async () => {
  const host = await createOrUpdateGuestSession('PrimaryHost');
  const cohost = await createOrUpdateGuestSession('CoHostUser');
  const created = await createRoom({ name: 'Test Lounge', hostUser: host });
  await joinRoom({ roomId: created.room.roomId, user: cohost });

  const coHosts = await setCoHost(created.room.roomId, cohost.userId, true);
  assert.deepEqual(coHosts, [cohost.userId]);

  const settings = await updateRoomSettings(created.room.roomId, { autoDj: true, vibe: 'Punjabi' });
  assert.equal(settings.autoDj, true);
  assert.equal(settings.vibe, 'Punjabi');

  const snapshot = await joinRoom({ roomId: created.room.roomId, user: cohost });
  assert.deepEqual(snapshot.room.coHostIds, [cohost.userId]);
  assert.equal(snapshot.room.autoDj, true);
  assert.equal(snapshot.room.vibe, 'Punjabi');

  const transferred = await transferHost(created.room.roomId, cohost.userId);
  assert.equal(transferred.hostId, cohost.userId);
  assert.deepEqual(transferred.coHostIds, []);

  await saveUserLibrary(host.userId, {
    favourites: [MOCK_TRACK_1],
    playlists: [{ id: 'pl_1', name: 'Chill', tracks: [MOCK_TRACK_1] }],
  });
  await createOrUpdateGuestSession('Renamed host', host);
  const lib = await getUserLibrary(host.userId);
  assert.equal(lib.favourites.length, 1);
  assert.equal(lib.playlists[0].name, 'Chill');

  const parsed = parseSyncedLrc('[00:12.50]First line\n[01:05.00]Second line');
  assert.equal(parsed.length, 2);
  assert.equal(parsed[0].time, 12.5);
  assert.equal(parsed[1].text, 'Second line');

  const aiPlan = parseAiPlaylistJson(
    '```json\n{"title":"Chill Hindi","description":"Soft acoustic vibes","queries":["Iktara - Kavita Seth","Tum Ho - Mohit Chauhan"]}\n```'
  );
  assert.equal(aiPlan.title, 'Chill Hindi');
  assert.equal(aiPlan.queries.length, 2);
});
