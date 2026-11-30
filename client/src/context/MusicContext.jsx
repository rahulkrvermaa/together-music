import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { api, ensureGuestSession, resolveMediaUrl } from '../services/api.js';
import { ensureYouTubePlayer, getYouTubePlayerSync } from '../utils/youtubePlayer.js';
import {
  cacheDefaultOfflinePack,
  cacheTrackOffline,
  getOfflineAudioObjectUrl,
  getOfflineTracks,
  removeOfflineTrack,
} from '../utils/offlineCache.js';

const MusicContext = createContext(null);

export function MusicProvider({ children }) {
  const [user, setUser] = useState(null);
  const [tracks, setTracks] = useState([]);
  const [artists, setArtists] = useState([]);
  const [recommendations, setRecommendations] = useState([]);
  const [providers, setProviders] = useState([]);
  const [loadingCatalog, setLoadingCatalog] = useState(true);
  const [catalogNotice, setCatalogNotice] = useState('');

  const [favourites, setFavourites] = useState(() => {
    try {
      const raw = JSON.parse(localStorage.getItem('together_favourites_v2') || '[]');
      return Array.isArray(raw) ? raw : [];
    } catch {
      return [];
    }
  });

  const [recentlyPlayed, setRecentlyPlayed] = useState(() => {
    try {
      const raw = JSON.parse(localStorage.getItem('together_recent') || '[]');
      return Array.isArray(raw) ? raw : [];
    } catch {
      return [];
    }
  });

  const [playlists, setPlaylists] = useState(() => {
    try {
      const raw = JSON.parse(localStorage.getItem('together_playlists') || '[]');
      return Array.isArray(raw) ? raw : [];
    } catch {
      return [];
    }
  });

  // Audio player state (unified HTML5 Audio + YouTube IFrame adapter)
  const htmlAudioRef = useRef(null);
  if (!htmlAudioRef.current && typeof Audio !== 'undefined') htmlAudioRef.current = new Audio();
  const sourceRevisionRef = useRef(0);
  const wantsPlaybackRef = useRef(false);
  const playIntentRef = useRef(0);
  const activeEngineRef = useRef('audio'); // 'audio' | 'youtube'
  const ytVideoIdRef = useRef(null);
  const ytLoadPromiseRef = useRef(null);
  const ytPendingSeekRef = useRef(null);
  const ytPlayCheckTimerRef = useRef(null);
  const ytPlayResolveRef = useRef(null);
  const ytCallbacksRef = useRef({});
  const audioRef = useRef({
    play: async () => {
      if (activeEngineRef.current === 'youtube') {
        wantsPlaybackRef.current = true;
        const intent = ++playIntentRef.current;
        const yt = ytLoadPromiseRef.current
          ? await ytLoadPromiseRef.current
          : await ensureYouTubePlayer(ytCallbacksRef.current);
        if (intent !== playIntentRef.current || activeEngineRef.current !== 'youtube') return;
        if (yt && ytVideoIdRef.current) {
          if (ytPlayCheckTimerRef.current) clearTimeout(ytPlayCheckTimerRef.current);
          ytPlayResolveRef.current?.();
          ytPlayResolveRef.current = null;
          const st = yt.getPlayerState?.();
          if (st === 1) return;
          yt.playVideo?.();
          await new Promise((resolve) => {
            ytPlayResolveRef.current = resolve;
            ytPlayCheckTimerRef.current = setTimeout(() => {
              ytPlayResolveRef.current = null;
              if (activeEngineRef.current === 'youtube') {
                const cur = yt.getPlayerState?.();
                if (cur !== 1 && cur !== 3) {
                  setAutoplayBlocked(true);
                }
              }
              resolve();
            }, 1200);
          });
        }
        return;
      }
      return htmlAudioRef.current?.play();
    },
    pause: () => {
      wantsPlaybackRef.current = false;
      playIntentRef.current++;
      setAutoplayBlocked(false);
      if (ytPlayCheckTimerRef.current) {
        clearTimeout(ytPlayCheckTimerRef.current);
        ytPlayCheckTimerRef.current = null;
      }
      if (ytPlayResolveRef.current) {
        ytPlayResolveRef.current();
        ytPlayResolveRef.current = null;
      }
      if (activeEngineRef.current === 'youtube') {
        getYouTubePlayerSync()?.pauseVideo?.();
      }
      htmlAudioRef.current?.pause();
      setIsPlaying(false);
      setIsBuffering(false);
    },
    get currentTime() {
      if (activeEngineRef.current === 'youtube') {
        return getYouTubePlayerSync()?.getCurrentTime?.() || 0;
      }
      return htmlAudioRef.current?.currentTime || 0;
    },
    set currentTime(val) {
      if (activeEngineRef.current === 'youtube') {
        ytPendingSeekRef.current = val;
        getYouTubePlayerSync()?.seekTo?.(val, true);
        return;
      }
      if (htmlAudioRef.current) {
        htmlAudioRef.current.currentTime = val;
      }
    },
    get paused() {
      if (activeEngineRef.current === 'youtube') {
        const st = getYouTubePlayerSync()?.getPlayerState?.();
        return st !== 1 && st !== 3;
      }
      return htmlAudioRef.current ? htmlAudioRef.current.paused : true;
    },
    get duration() {
      if (activeEngineRef.current === 'youtube') {
        return getYouTubePlayerSync()?.getDuration?.() || 0;
      }
      return htmlAudioRef.current?.duration || 0;
    },
    get src() {
      if (activeEngineRef.current === 'youtube') {
        return ytVideoIdRef.current ? `yt://${ytVideoIdRef.current}` : '';
      }
      return htmlAudioRef.current?.src || '';
    },
    set volume(v) {
      if (htmlAudioRef.current) htmlAudioRef.current.volume = v;
      getYouTubePlayerSync()?.setVolume?.(Math.round(v * 100));
    },
  });
  const [currentTrack, setCurrentTrack] = useState(null);
  const [soloQueue, setSoloQueue] = useState([]);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isBuffering, setIsBuffering] = useState(false);
  const [audioError, setAudioError] = useState(null);
  const [autoplayBlocked, setAutoplayBlocked] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolumeState] = useState(() => {
    const saved = localStorage.getItem('together_volume');
    return saved ? Number(saved) : 0.8;
  });
  const [isMuted, setIsMuted] = useState(false);
  const [shuffle, setShuffle] = useState(false);
  const [repeat, setRepeat] = useState('off'); // 'off' | 'one' | 'all'

  // Active room binding
  const [activeRoomId, setActiveRoomId] = useState(null);
  const [isRoomMode, setIsRoomMode] = useState(false);
  const onRoomTrackEndedRef = useRef(null);

  // Sleep timer & offline state
  const [sleepEndTime, setSleepEndTime] = useState(null);
  const [sleepMinutesLeft, setSleepMinutesLeft] = useState(0);
  const [isOnline, setIsOnline] = useState(typeof navigator !== 'undefined' ? navigator.onLine : true);
  const [offlineTracks, setOfflineTracks] = useState(() => getOfflineTracks());
  const activeObjectUrlRef = useRef(null);
  const libraryHydratedRef = useRef(false);

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  // Initialize session & live catalog
  const loadCatalog = useCallback(async () => {
    setLoadingCatalog(true);
    try {
      try {
        const session = await ensureGuestSession();
        setUser(session);
        // Hydrate cloud library (MongoDB) if available
        try {
          const { data: lib } = await api.get('/library');
          if (Array.isArray(lib?.favourites) && lib.favourites.length > 0) {
            setFavourites(lib.favourites);
            localStorage.setItem('together_favourites_v2', JSON.stringify(lib.favourites));
          }
          if (Array.isArray(lib?.playlists) && lib.playlists.length > 0) {
            setPlaylists(lib.playlists);
            localStorage.setItem('together_playlists', JSON.stringify(lib.playlists));
          }
        } catch {
          // fallback to localStorage silently
        } finally {
          libraryHydratedRef.current = true;
        }
      } catch (err) {
        console.warn('[MusicContext] Guest session init skipped:', err.message);
        libraryHydratedRef.current = true;
      }

      const [tracksRes, artistsRes, providersRes, recsRes] = await Promise.allSettled([
        api.get('/music/search'),
        api.get('/music/artists'),
        api.get('/music/providers'),
        api.get('/music/recommendations'),
      ]);

      const tracksData = tracksRes.status === 'fulfilled' ? tracksRes.value.data : {};
      let loadedTracks = tracksData.tracks || [];
      if (loadedTracks.length === 0) {
        const cachedOffline = getOfflineTracks();
        if (cachedOffline.length > 0) {
          loadedTracks = cachedOffline;
        }
      }
      setTracks(loadedTracks);
      setArtists(artistsRes.status === 'fulfilled' ? artistsRes.value.data.artists || [] : []);
      setProviders(providersRes.status === 'fulfilled' ? providersRes.value.data.providers || [] : []);
      setRecommendations(recsRes.status === 'fulfilled' ? recsRes.value.data.tracks || [] : []);

      if (tracksRes.status === 'rejected' && loadedTracks.length === 0) {
        setCatalogNotice('Offline or server unreachable. Save tracks for offline playback in My Library.');
      } else {
        setCatalogNotice('');
      }

      if (loadedTracks.length > 0) {
        setCurrentTrack((prev) => prev || loadedTracks[0]);
        setDuration((prev) => prev || loadedTracks[0].duration || 0);
      }
    } finally {
      setLoadingCatalog(false);
    }
  }, []);

  useEffect(() => {
    loadCatalog();
  }, [loadCatalog]);

  // Real-time recommendations refresh when current track changes
  useEffect(() => {
    if (!currentTrack) return;
    let active = true;
    api
      .get('/music/recommendations', {
        params: {
          seedTrackId: currentTrack.id,
          genre: currentTrack.genre || '',
          artist: currentTrack.artist || '',
        },
      })
      .then(({ data }) => {
        if (active && Array.isArray(data.tracks) && data.tracks.length > 0) {
          setRecommendations(data.tracks);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [currentTrack?.id]);

  // Dynamic document title
  useEffect(() => {
    if (isPlaying && currentTrack) {
      document.title = `▶ ${currentTrack.title} — TOGETHER`;
    } else {
      document.title = 'TOGETHER — Synchronized Music Listening';
    }
  }, [isPlaying, currentTrack]);

  const updateDisplayName = useCallback(async (displayName) => {
    const session = await ensureGuestSession(displayName);
    setUser(session);
    return session;
  }, []);

  const isFavourite = useCallback(
    (trackId) => favourites.some((t) => (typeof t === 'string' ? t === trackId : t.id === trackId)),
    [favourites]
  );

  const toggleFavourite = useCallback(
    (trackOrId) => {
      const id = typeof trackOrId === 'string' ? trackOrId : trackOrId?.id;
      if (!id) return;
      const trackObj =
        typeof trackOrId === 'object'
          ? trackOrId
          : tracks.find((t) => t.id === id) ||
            recommendations.find((t) => t.id === id) ||
            recentlyPlayed.find((t) => t.id === id) ||
            (currentTrack?.id === id ? currentTrack : null);

      setFavourites((prev) => {
        const exists = prev.some((item) => (typeof item === 'string' ? item === id : item.id === id));
        const next = exists
          ? prev.filter((item) => (typeof item === 'string' ? item !== id : item.id !== id))
          : trackObj
            ? [trackObj, ...prev]
            : prev;
        localStorage.setItem('together_favourites_v2', JSON.stringify(next));
        return next;
      });
    },
    [tracks, recommendations, recentlyPlayed, currentTrack]
  );

  const createPlaylist = useCallback((name, initialTracks = []) => {
    const clean = (name || '').trim();
    if (!clean) return null;
    const pl = {
      id: `pl_${Date.now()}`,
      name: clean,
      tracks: Array.isArray(initialTracks) ? initialTracks : [],
    };
    setPlaylists((prev) => {
      const next = [pl, ...prev];
      localStorage.setItem('together_playlists', JSON.stringify(next));
      return next;
    });
    return pl;
  }, []);

  const addTrackToPlaylist = useCallback((playlistId, track) => {
    if (!track) return;
    setPlaylists((prev) => {
      const next = prev.map((pl) => {
        if (pl.id !== playlistId) return pl;
        if (pl.tracks.some((t) => t.id === track.id)) return pl;
        return { ...pl, tracks: [...pl.tracks, track] };
      });
      localStorage.setItem('together_playlists', JSON.stringify(next));
      return next;
    });
  }, []);

  const deletePlaylist = useCallback((playlistId) => {
    setPlaylists((prev) => {
      const next = prev.filter((pl) => pl.id !== playlistId);
      localStorage.setItem('together_playlists', JSON.stringify(next));
      return next;
    });
  }, []);

  const removeTrackFromPlaylist = useCallback((playlistId, trackId) => {
    setPlaylists((prev) => {
      const next = prev.map((pl) => {
        if (pl.id !== playlistId) return pl;
        return { ...pl, tracks: pl.tracks.filter((t) => t.id !== trackId) };
      });
      localStorage.setItem('together_playlists', JSON.stringify(next));
      return next;
    });
  }, []);

  const recordRecent = useCallback((track) => {
    if (!track) return;
    setRecentlyPlayed((prev) => {
      const next = [track, ...prev.filter((t) => t.id !== track.id)].slice(0, 14);
      localStorage.setItem('together_recent', JSON.stringify(next));
      return next;
    });
  }, []);

  // Sync volume & mute without re-attaching audio listeners
  useEffect(() => {
    const vol = isMuted ? 0 : volume;
    if (htmlAudioRef.current) {
      htmlAudioRef.current.volume = vol;
    }
    getYouTubePlayerSync()?.setVolume?.(Math.round(vol * 100));
  }, [volume, isMuted]);

  // Wire HTML5 Audio events
  useEffect(() => {
    const audio = htmlAudioRef.current;
    if (!audio) return;

    const onTimeUpdate = () => setCurrentTime(audio.currentTime || 0);
    const onLoadedMetadata = () => {
      if (Number.isFinite(audio.duration) && audio.duration > 0) {
        setDuration(audio.duration);
      }
    };
    const onWaiting = () => setIsBuffering(true);
    const onCanPlay = () => setIsBuffering(false);
    const onPlaying = () => {
      setIsBuffering(false);
      setIsPlaying(true);
      setAutoplayBlocked(false);
      setAudioError(null);
    };
    const onPause = () => setIsPlaying(false);
    const onError = () => {
      setIsBuffering(false);
      setIsPlaying(false);
      setAudioError('Unable to stream this track. Check audio source.');
    };

    const handlers = { timeupdate: onTimeUpdate, loadedmetadata: onLoadedMetadata, waiting: onWaiting,
      canplay: onCanPlay, playing: onPlaying, pause: onPause, error: onError };
    const listeners = Object.entries(handlers).map(([name, handle]) => {
      const listener = () => { if (activeEngineRef.current === 'audio') handle(); };
      audio.addEventListener(name, listener);
      return [name, listener];
    });
    return () => listeners.forEach(([name, listener]) => audio.removeEventListener(name, listener));
  }, []);

  const loadTrackSource = useCallback(
    (track, { autoplay = false, startSeconds = 0 } = {}) => {
      const audio = htmlAudioRef.current;
      if (!track) return;
      const revision = ++sourceRevisionRef.current;
      playIntentRef.current++;
      wantsPlaybackRef.current = autoplay;

      if (track.provider === 'youtube' && track.providerTrackId) {
        if (audio) audio.pause();
        activeEngineRef.current = 'youtube';
        ytVideoIdRef.current = track.providerTrackId;
        ytPendingSeekRef.current = startSeconds > 0 ? startSeconds : null;
        setCurrentTime(startSeconds || 0);
        setDuration(track.duration || 0);
        setAudioError(null);
        ytLoadPromiseRef.current = ensureYouTubePlayer(ytCallbacksRef.current)
          .then((yt) => {
            if (revision !== sourceRevisionRef.current) return null;
            yt.setVolume?.(Math.round((audio?.volume ?? 1) * 100));
            if (autoplay && wantsPlaybackRef.current) {
              yt.loadVideoById?.({
                videoId: track.providerTrackId,
                startSeconds: Math.max(0, startSeconds || 0),
              });
            } else {
              yt.cueVideoById?.(track.providerTrackId, Math.max(0, startSeconds || 0));
            }
            return yt;
          })
          .catch((err) => {
            if (revision === sourceRevisionRef.current) {
              ytVideoIdRef.current = null;
              setAudioError(err.message || 'Could not load YouTube player.');
            }
            return null;
          });
        setCurrentTrack(track);
        recordRecent(track);
        return;
      }

      if (!audio) return;
      activeEngineRef.current = 'audio';
      ytVideoIdRef.current = null;
      getYouTubePlayerSync()?.pauseVideo?.();

      const src = resolveMediaUrl(track.streamUrl);
      if (!src) {
        setAudioError('No authorized stream URL available for this track.');
        setIsPlaying(false);
        return;
      }
      if (audio.dataset.trackId !== track.id) {
        if (activeObjectUrlRef.current) {
          URL.revokeObjectURL(activeObjectUrlRef.current);
          activeObjectUrlRef.current = null;
        }
        audio.src = src;
        audio.dataset.trackId = track.id;
        audio.load();
        setCurrentTime(0);
        setDuration(track.duration || 0);
        setAudioError(null);

        // Prefer offline cached blob if available (enables zero-internet playback)
        getOfflineAudioObjectUrl(track.offlineUrl || src).then((objUrl) => {
          if (!objUrl || activeEngineRef.current !== 'audio' || audio.dataset.trackId !== track.id) {
            if (objUrl) URL.revokeObjectURL(objUrl);
            return;
          }
          const wasPlaying = !audio.paused;
          const position = audio.currentTime;
          activeObjectUrlRef.current = objUrl;
          audio.src = objUrl;
          audio.load();
          audio.currentTime = position;
          if (wasPlaying) audio.play().catch(() => {});
        });
      }
      setCurrentTrack(track);
      recordRecent(track);
    },
    [recordRecent]
  );

  const playSoloTrack = useCallback(
    async (track, queueList = null) => {
      const audio = audioRef.current;
      if (!audio || !track) return;
      setAudioError(null);
      setAutoplayBlocked(false);
      if (queueList) setSoloQueue(queueList);

      loadTrackSource(track, { autoplay: track.provider === 'youtube' });
      try {
        await audio.play();
      } catch (err) {
        if (err.name === 'AbortError') return;
        if (err.name === 'NotAllowedError') {
          setAutoplayBlocked(true);
        } else {
          setAudioError('Playback failed: ' + err.message);
        }
        setIsPlaying(false);
      }
    },
    [loadTrackSource]
  );

  const toggleSoloPlayPause = useCallback(async () => {
    const audio = audioRef.current;
    if (!audio || !currentTrack) return;
    if (audio.paused && !isPlaying) {
      if (!audio.src) {
        loadTrackSource(currentTrack, {
          autoplay: currentTrack.provider === 'youtube',
          startSeconds: currentTime,
        });
      }
      try {
        await audio.play();
      } catch (err) {
        if (err.name === 'AbortError') return;
        if (err.name === 'NotAllowedError') {
          setAutoplayBlocked(true);
        } else {
          setAudioError('Playback failed: ' + err.message);
        }
      }
    } else {
      audio.pause();
    }
  }, [currentTrack, isPlaying, currentTime, loadTrackSource]);

  const seekSolo = useCallback(
    (seconds) => {
      const audio = audioRef.current;
      if (!audio || !Number.isFinite(seconds)) return;
      const position = Math.max(0, Math.min(seconds, audio.duration || duration || 0));
      audio.currentTime = position;
      setCurrentTime(position);
    },
    [duration]
  );

  const playNextSolo = useCallback(() => {
    const pool = soloQueue.length > 0 ? soloQueue : recommendations.length > 0 ? recommendations : tracks;
    if (pool.length === 0) return;
    if (shuffle) {
      const rand = pool[Math.floor(Math.random() * pool.length)];
      playSoloTrack(rand);
      return;
    }
    const idx = pool.findIndex((t) => t.id === currentTrack?.id);
    const next = pool[(idx + 1) % pool.length];
    playSoloTrack(next);
  }, [soloQueue, recommendations, tracks, shuffle, currentTrack, playSoloTrack]);

  const playPrevSolo = useCallback(() => {
    const pool = soloQueue.length > 0 ? soloQueue : tracks;
    if (pool.length === 0) return;
    if (currentTime > 3) {
      seekSolo(0);
      return;
    }
    const idx = pool.findIndex((t) => t.id === currentTrack?.id);
    const prev = pool[(idx - 1 + pool.length) % pool.length];
    playSoloTrack(prev);
  }, [soloQueue, tracks, currentTime, currentTrack, playSoloTrack, seekSolo]);

  useEffect(() => {
    const audio = htmlAudioRef.current;
    const onEnded = () => {
      if (isRoomMode) {
        onRoomTrackEndedRef.current?.();
        return;
      }
      if (repeat === 'one') {
        audioRef.current.currentTime = 0;
        audioRef.current.play().catch(() => {});
      } else {
        playNextSolo();
      }
    };

    const callbacks = {
      onAutoplayBlocked: () => { setAutoplayBlocked(true); setIsBuffering(false); },
      onTimeUpdate: (t) => setCurrentTime(t),
      onDuration: (d) => setDuration(d),
      onBuffering: (b) => setIsBuffering(b),
      onPlaying: () => {
        if (ytPlayCheckTimerRef.current) {
          clearTimeout(ytPlayCheckTimerRef.current);
          ytPlayCheckTimerRef.current = null;
        }
        if (ytPlayResolveRef.current) {
          ytPlayResolveRef.current();
          ytPlayResolveRef.current = null;
        }
        setIsBuffering(false);
        setIsPlaying(true);
        setAutoplayBlocked(false);
        setAudioError(null);
        if (ytPendingSeekRef.current !== null) {
          const target = ytPendingSeekRef.current;
          ytPendingSeekRef.current = null;
          const yt = getYouTubePlayerSync();
          if (yt && Math.abs((yt.getCurrentTime?.() || 0) - target) > 0.75) {
            yt.seekTo?.(target, true);
          }
        }
      },
      onPause: () => setIsPlaying(false),
      onEnded,
      onError: (msg) => {
        setIsBuffering(false);
        setIsPlaying(false);
        setAudioError(msg);
      },
    };

    for (const [name, callback] of Object.entries(callbacks)) {
      ytCallbacksRef.current[name] = (...args) => {
        if (activeEngineRef.current === 'youtube') callback(...args);
      };
    }
    if (!audio) return;
    audio.addEventListener('ended', onEnded);
    return () => audio.removeEventListener('ended', onEnded);
  }, [isRoomMode, repeat, playNextSolo]);

  const setVolume = useCallback(
    (val) => {
      const v = Math.max(0, Math.min(1, val));
      setVolumeState(v);
      localStorage.setItem('together_volume', String(v));
      if (audioRef.current) {
        audioRef.current.volume = isMuted ? 0 : v;
      }
    },
    [isMuted]
  );

  const toggleMute = useCallback(() => {
    setIsMuted((prev) => {
      const next = !prev;
      if (audioRef.current) {
        audioRef.current.volume = next ? 0 : volume;
      }
      return next;
    });
  }, [volume]);

  const unlockAudio = useCallback(async () => {
    const audio = audioRef.current;
    if (!audio) return;
    try {
      setAutoplayBlocked(false);
      await audio.play();
    } catch (err) {
      setAudioError('Could not enable audio: ' + err.message);
    }
  }, []);

  // Cloud-sync favourites & playlists to MongoDB
  useEffect(() => {
    if (!libraryHydratedRef.current || !user) return;
    const t = setTimeout(() => {
      api.put('/library', { favourites, playlists }).catch(() => {});
    }, 600);
    return () => clearTimeout(t);
  }, [favourites, playlists, user]);

  // Sleep Timer countdown & auto-pause
  const setSleepTimer = useCallback((minutes) => {
    if (!minutes || minutes <= 0) {
      setSleepEndTime(null);
      setSleepMinutesLeft(0);
      return;
    }
    setSleepEndTime(Date.now() + minutes * 60 * 1000);
    setSleepMinutesLeft(minutes);
  }, []);

  useEffect(() => {
    if (!sleepEndTime) {
      setSleepMinutesLeft(0);
      return;
    }
    const tick = () => {
      const diffMs = sleepEndTime - Date.now();
      if (diffMs <= 0) {
        audioRef.current.pause();
        setSleepEndTime(null);
        setSleepMinutesLeft(0);
      } else {
        setSleepMinutesLeft(Math.ceil(diffMs / 60000));
      }
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [sleepEndTime]);

  // Global keyboard shortcuts (Space: play/pause, M: mute, Left/Right: seek ±5s)
  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.target?.closest?.('button, a, dialog')) return;
      const tag = e.target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || e.target?.isContentEditable) {
        return;
      }
      if (e.code === 'Space' && !isRoomMode) {
        e.preventDefault();
        toggleSoloPlayPause();
      } else if (e.code === 'KeyM') {
        toggleMute();
      } else if (e.code === 'ArrowRight' && !isRoomMode) {
        e.preventDefault();
        seekSolo(currentTime + 5);
      } else if (e.code === 'ArrowLeft' && !isRoomMode) {
        e.preventDefault();
        seekSolo(Math.max(0, currentTime - 5));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isRoomMode, toggleSoloPlayPause, toggleMute, seekSolo, currentTime]);

  const saveTrackOffline = useCallback(async (track) => {
    await cacheTrackOffline(track);
    setOfflineTracks(getOfflineTracks());
  }, []);

  const deleteOfflineTrack = useCallback(async (trackId) => {
    const next = await removeOfflineTrack(trackId);
    setOfflineTracks(next);
  }, []);

  const downloadOfflinePack = useCallback(async () => {
    const next = await cacheDefaultOfflinePack();
    setOfflineTracks(next);
    return next;
  }, []);

  return (
    <MusicContext.Provider
      value={{
        user,
        updateDisplayName,
        tracks,
        artists,
        recommendations,
        providers,
        loadingCatalog,
        catalogNotice,
        retryCatalog: loadCatalog,
        favourites,
        isFavourite,
        toggleFavourite,
        playlists,
        createPlaylist,
        addTrackToPlaylist,
        deletePlaylist,
        removeTrackFromPlaylist,
        recentlyPlayed,
        audioRef,
        currentTrack,
        setCurrentTrack,
        soloQueue,
        setSoloQueue,
        isPlaying,
        setIsPlaying,
        isBuffering,
        audioError,
        setAudioError,
        autoplayBlocked,
        setAutoplayBlocked,
        unlockAudio,
        currentTime,
        setCurrentTime,
        duration,
        setDuration,
        volume,
        setVolume,
        isMuted,
        toggleMute,
        shuffle,
        setShuffle,
        repeat,
        setRepeat,
        loadTrackSource,
        playSoloTrack,
        toggleSoloPlayPause,
        seekSolo,
        playNextSolo,
        playPrevSolo,
        activeRoomId,
        setActiveRoomId,
        isRoomMode,
        setIsRoomMode,
        onRoomTrackEndedRef,
        sleepMinutesLeft,
        setSleepTimer,
        isOnline,
        offlineTracks,
        saveTrackOffline,
        deleteOfflineTrack,
        downloadOfflinePack,
      }}
    >
      {children}
    </MusicContext.Provider>
  );
}

export function useMusic() {
  const ctx = useContext(MusicContext);
  if (!ctx) throw new Error('useMusic must be used inside MusicProvider');
  return ctx;
}
