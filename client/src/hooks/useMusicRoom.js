import { useCallback, useEffect, useRef, useState } from 'react';
import { getSocket } from '../services/socket.js';
import { useMusic } from '../context/MusicContext.jsx';

export function useMusicRoom(roomId) {
  const {
    user,
    audioRef,
    loadTrackSource,
    setAutoplayBlocked,
    setAudioError,
    setActiveRoomId,
    setIsRoomMode,
    setCurrentTrack,
    setIsPlaying,
    setCurrentTime,
    setDuration,
    onRoomTrackEndedRef,
  } = useMusic();

  const [roomState, setRoomState] = useState(null);
  const [connectionStatus, setConnectionStatus] = useState('connecting'); // 'connected' | 'connecting' | 'disconnected'
  const [syncNotice, setSyncNotice] = useState(null);
  const [error, setError] = useState(null);
  const [roomClosed, setRoomClosed] = useState(false);
  const [messages, setMessages] = useState([]);
  const [reactions, setReactions] = useState([]);
  const [songRequests, setSongRequests] = useState([]);

  const clockOffsetRef = useRef(0);
  const scheduledTimerRef = useRef(null);
  const playbackRef = useRef(null);
  const currentTrackRef = useRef(null);
  const lastAppliedRevisionRef = useRef(0);

  const isPrimaryHost = Boolean(
    roomState?.room?.hostId && user?.userId && roomState.room.hostId === user.userId
  );
  const isHost = Boolean(
    isPrimaryHost ||
      (user?.userId &&
        Array.isArray(roomState?.room?.coHostIds) &&
        roomState.room.coHostIds.includes(user.userId))
  );

  const applyServerPlayback = useCallback(
    (playback, track, { force = false } = {}) => {
      if (
        !force &&
        playback?.revision &&
        playback.revision === lastAppliedRevisionRef.current &&
        playback.trackId === playbackRef.current?.trackId &&
        playback.status === playbackRef.current?.status
      ) {
        return;
      }
      if (playback?.revision) {
        lastAppliedRevisionRef.current = playback.revision;
      }

      playbackRef.current = playback;
      if (track) currentTrackRef.current = track;
      const activeTrack = track || currentTrackRef.current;
      const audio = audioRef.current;
      if (!audio) return;

      if (scheduledTimerRef.current) {
        clearTimeout(scheduledTimerRef.current);
        scheduledTimerRef.current = null;
      }

      if (!playback || !playback.trackId) {
        if (activeTrack) {
          loadTrackSource(activeTrack);
          setCurrentTrack(activeTrack);
        }
        audio.pause();
        setIsPlaying(false);
        return;
      }

      const estimatedServerNow = Date.now() + clockOffsetRef.current;

      if (playback.status === 'paused') {
        if (activeTrack) {
          loadTrackSource(activeTrack, { autoplay: false, startSeconds: playback.position || 0 });
          setCurrentTrack(activeTrack);
          setDuration(activeTrack.duration || 0);
        }
        audio.pause();
        setIsPlaying(false);
        if (Number.isFinite(playback.position)) {
          audio.currentTime = playback.position;
          setCurrentTime(playback.position);
        }
        return;
      }

      if (playback.status === 'playing') {
        const delayMs = playback.startedAt - estimatedServerNow;
        const startAudio = async (targetPos) => {
          const pos = Math.max(0, targetPos);
          if (activeTrack) {
            loadTrackSource(activeTrack, {
              autoplay: activeTrack.provider === 'youtube',
              startSeconds: pos,
            });
            setCurrentTrack(activeTrack);
            setDuration(activeTrack.duration || 0);
          }
          if (activeTrack?.provider !== 'youtube') {
            if (Math.abs(audio.currentTime - pos) > 0.35) {
              audio.currentTime = pos;
            }
          }
          setCurrentTime(pos);
          try {
            await audio.play();
          } catch (err) {
            if (err.name === 'NotAllowedError') {
              setAutoplayBlocked(true);
            } else if (err.name !== 'AbortError') {
              setAudioError('Synchronized playback failed: ' + err.message);
            }
          }
        };

        if (delayMs > 30) {
          if (activeTrack) {
            loadTrackSource(activeTrack, { autoplay: false, startSeconds: playback.position || 0 });
            setCurrentTrack(activeTrack);
            setDuration(activeTrack.duration || 0);
          }
          setCurrentTime(Math.max(0, playback.position || 0));
          scheduledTimerRef.current = setTimeout(() => {
            startAudio((playback.position || 0) + Math.max(0, (Date.now() + clockOffsetRef.current - playback.startedAt) / 1000));
          }, delayMs);
        } else {
          const elapsedSec = Math.max(0, (estimatedServerNow - playback.startedAt) / 1000);
          startAudio((playback.position || 0) + elapsedSec);
        }
      }
    },
    [audioRef, loadTrackSource, setAudioError, setAutoplayBlocked, setCurrentTime, setCurrentTrack, setDuration, setIsPlaying]
  );

  // Connect & sync room
  useEffect(() => {
    if (!roomId || !user) return;
    const token = localStorage.getItem('together_token');
    if (!token) return;

    setActiveRoomId(roomId);
    setIsRoomMode(true);
    setError(null);
    setRoomClosed(false);
    setRoomState(null);
    setMessages([]);
    setSongRequests([]);

    const socket = getSocket(token);
    if (!socket.connected) {
      setConnectionStatus('connecting');
      socket.connect();
    }

    const measureClockOffset = () => {
      const t0 = Date.now();
      socket.emit('sync:ping', t0, ({ clientTime, serverTime }) => {
        const t1 = Date.now();
        const rtt = t1 - clientTime;
        clockOffsetRef.current = serverTime - (clientTime + rtt / 2);
      });
    };

    const onConnect = () => {
      setConnectionStatus('connected');
      measureClockOffset();
      socket.emit('join-room', { roomId }, (res) => {
        if (res && !res.ok) {
          setError(res.error || 'Could not join listening room.');
        }
      });
    };

    const onDisconnect = () => {
      setConnectionStatus('disconnected');
    };

    const onRoomState = (state) => {
      if (state.room.roomId !== roomId || state.room.playback?.revision < lastAppliedRevisionRef.current) return;
      setError(null);
      setRoomState(state);
      applyServerPlayback(state.room.playback, state.currentTrack, { force: true });
    };

    const onPlaybackUpdated = ({ roomId: eventRoom, playback, currentTrack }) => {
      if (eventRoom !== roomId || playback.revision < lastAppliedRevisionRef.current) return;
      setRoomState((prev) =>
        prev
          ? {
              ...prev,
              currentTrack: currentTrack || prev.currentTrack,
              room: { ...prev.room, playback },
            }
          : prev
      );
      applyServerPlayback(playback, currentTrack);
    };

    const onTrackChanged = ({ roomId: eventRoom, track, playback }) => {
      if (eventRoom !== roomId || playback.revision < lastAppliedRevisionRef.current) return;
      setRoomState((prev) =>
        prev
          ? {
              ...prev,
              currentTrack: track,
              room: { ...prev.room, playback, currentTrackId: track?.id },
            }
          : prev
      );
      applyServerPlayback(playback, track);
    };

    const onQueueUpdated = ({ queue }) => {
      setRoomState((prev) => (prev ? { ...prev, queue } : prev));
    };

    const onListenerJoined = ({ listener, listeners }) => {
      setRoomState((prev) => (prev ? { ...prev, listeners } : prev));
      if (listener && listener.userId !== user.userId) {
        setSyncNotice(`${listener.displayName} joined the room`);
        setTimeout(() => setSyncNotice(null), 3500);
      }
    };

    const onListenerLeft = ({ displayName, listeners }) => {
      setRoomState((prev) => (prev ? { ...prev, listeners } : prev));
      if (displayName) {
        setSyncNotice(`${displayName} left the room`);
        setTimeout(() => setSyncNotice(null), 3500);
      }
    };

    const onRoomClosed = () => {
      clearTimeout(scheduledTimerRef.current);
      playbackRef.current = null;
      setRoomClosed(true);
      if (audioRef.current) audioRef.current.pause();
    };

    const onConnectionError = ({ message }) => {
      setError(message);
    };

    const onChatMessage = (msg) => {
      setMessages((prev) => [...prev.slice(-59), msg]);
    };

    const onChatHistory = ({ messages: history }) => {
      if (Array.isArray(history)) {
        setMessages(history.slice(-60));
      }
    };

    const onKicked = () => {
      setError('You were removed from this listening room by the host.');
      onRoomClosed();
    };

    const onReaction = (rx) => {
      setReactions((prev) => [...prev.slice(-14), rx]);
      setTimeout(() => {
        setReactions((prev) => prev.filter((item) => item.id !== rx.id));
      }, 3000);
    };

    const onSongRequestsUpdated = ({ requests }) => {
      setSongRequests(Array.isArray(requests) ? requests : []);
    };

    const onRolesUpdated = ({ hostId, coHostIds }) => {
      setRoomState((prev) =>
        prev
          ? {
              ...prev,
              room: { ...prev.room, hostId, coHostIds: coHostIds || [] },
            }
          : prev
      );
    };

    const onSettingsUpdated = ({ autoDj, vibe }) => {
      setRoomState((prev) =>
        prev
          ? {
              ...prev,
              room: { ...prev.room, autoDj: Boolean(autoDj), vibe: vibe || prev.room.vibe },
            }
          : prev
      );
    };

    socket.on('connect', onConnect);
    socket.on('connect_error', onConnectionError);
    socket.on('disconnect', onDisconnect);
    socket.on('room-state', onRoomState);
    socket.on('playback-updated', onPlaybackUpdated);
    socket.on('track-changed', onTrackChanged);
    socket.on('queue-updated', onQueueUpdated);
    socket.on('listener-joined', onListenerJoined);
    socket.on('listener-left', onListenerLeft);
    socket.on('room-closed', onRoomClosed);
    socket.on('connection-error', onConnectionError);
    socket.on('room-chat-message', onChatMessage);
    socket.on('room-chat-history', onChatHistory);
    socket.on('kicked-from-room', onKicked);
    socket.on('room-reaction', onReaction);
    socket.on('song-requests-updated', onSongRequestsUpdated);
    socket.on('room-roles-updated', onRolesUpdated);
    socket.on('room-settings-updated', onSettingsUpdated);

    if (socket.connected) {
      onConnect();
    }

    // Periodic clock-offset refresh every 30s to prevent long-session drift
    const clockInterval = setInterval(() => {
      if (socket.connected) measureClockOffset();
    }, 30000);

    // Periodic drift correction every 4 seconds
    const driftInterval = setInterval(() => {
      const pb = playbackRef.current;
      const audio = audioRef.current;
      if (!socket.connected) return;
      if (!pb || pb.status !== 'playing' || !audio || audio.paused) return;
      const estServerNow = Date.now() + clockOffsetRef.current;
      const expectedPos = (pb.position || 0) + Math.max(0, (estServerNow - pb.startedAt) / 1000);
      const threshold = currentTrackRef.current?.provider === 'youtube' ? 1.8 : 0.65;
      if (Math.abs(audio.currentTime - expectedPos) > threshold) {
        audio.currentTime = expectedPos;
      }
    }, 4000);

    return () => {
      clearInterval(clockInterval);
      clearInterval(driftInterval);
      if (scheduledTimerRef.current) clearTimeout(scheduledTimerRef.current);
      if (socket.connected) socket.emit('leave-room', { roomId });
      audioRef.current?.pause();
      lastAppliedRevisionRef.current = 0;
      currentTrackRef.current = null;
      playbackRef.current = null;
      socket.off('connect', onConnect);
      socket.off('connect_error', onConnectionError);
      socket.off('disconnect', onDisconnect);
      socket.off('room-state', onRoomState);
      socket.off('playback-updated', onPlaybackUpdated);
      socket.off('track-changed', onTrackChanged);
      socket.off('queue-updated', onQueueUpdated);
      socket.off('listener-joined', onListenerJoined);
      socket.off('listener-left', onListenerLeft);
      socket.off('room-closed', onRoomClosed);
      socket.off('connection-error', onConnectionError);
      socket.off('room-chat-message', onChatMessage);
      socket.off('room-chat-history', onChatHistory);
      socket.off('kicked-from-room', onKicked);
      socket.off('room-reaction', onReaction);
      socket.off('song-requests-updated', onSongRequestsUpdated);
      socket.off('room-roles-updated', onRolesUpdated);
      socket.off('room-settings-updated', onSettingsUpdated);
      setIsRoomMode(false);
      setActiveRoomId(null);
    };
  }, [roomId, user, applyServerPlayback, audioRef, setActiveRoomId, setIsRoomMode]);

  const emitAck = useCallback((event, payload) => {
    return new Promise((resolve) => {
      const token = localStorage.getItem('together_token');
      const socket = getSocket(token);
      if (!socket.connected) return resolve({ ok: false, error: 'Room disconnected.' });
      socket.timeout(15000).emit(event, payload, (err, res) =>
        resolve(err ? { ok: false, error: 'Room request timed out.' } : res || { ok: true })
      );
    });
  }, []);

  const isHostRef = useRef(isHost);
  isHostRef.current = isHost;

  useEffect(() => {
    if (!onRoomTrackEndedRef) return;
    onRoomTrackEndedRef.current = () => {
      if (isHostRef.current && roomId) {
        emitAck('host-next', { roomId, autoAdvance: true, revision: playbackRef.current?.revision });
      }
    };
    return () => {
      onRoomTrackEndedRef.current = null;
    };
  }, [onRoomTrackEndedRef, emitAck, roomId]);

  return {
    roomState,
    isHost,
    isPrimaryHost,
    connectionStatus,
    syncNotice,
    error,
    roomClosed,
    messages,
    reactions,
    songRequests,
    requestPlay: (trackId) => emitAck('request-play', { roomId, trackId }),
    respondSongRequest: (requestId, approve) =>
      emitAck('host-respond-request', { roomId, requestId, approve }),
    setCoHost: (targetUserId, enabled) =>
      emitAck('host-set-cohost', { roomId, targetUserId, enabled }),
    transferHost: (newHostId) => emitAck('host-transfer', { roomId, newHostId }),
    updateRoomSettings: ({ autoDj, vibe }) =>
      emitAck('host-update-settings', { roomId, autoDj, vibe }),
    sendChat: (text) => emitAck('room-chat', { roomId, text }),
    sendReaction: (emoji) => {
      const token = localStorage.getItem('together_token');
      getSocket(token).emit('room-reaction', { roomId, emoji });
    },
    hostPlay: (trackId, position) => emitAck('host-play', { roomId, trackId, position }),
    hostPause: (position) => emitAck('host-pause', { roomId, position }),
    hostSeek: (position) => emitAck('host-seek', { roomId, position }),
    hostNext: () => emitAck('host-next', { roomId }),
    hostPrev: () => emitAck('host-prev', { roomId }),
    kickListener: (targetUserId) => emitAck('host-kick', { roomId, targetUserId }),
    addToQueue: (trackId) => emitAck('add-to-queue', { roomId, trackId }),
    removeFromQueue: (itemId) => emitAck('remove-from-queue', { roomId, itemId }),
    reorderQueue: (orderedItemIds) => emitAck('reorder-queue', { roomId, orderedItemIds }),
    closeRoom: () => emitAck('host-close-room', { roomId }),
    resync: () => emitAck('request-room-state', { roomId }),
  };
}
