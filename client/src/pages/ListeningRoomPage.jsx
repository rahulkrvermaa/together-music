import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  Play,
  Pause,
  SkipForward,
  Copy,
  Check,
  Crown,
  Lock,
  Globe,
  Trash2,
  ArrowUp,
  ArrowDown,
  Search,
  Plus,
  LogOut,
  Volume1,
  RefreshCw,
  Send,
  MessageCircle,
  X,
  Hand,
  Mic2,
  Sparkles,
  ShieldCheck,
} from 'lucide-react';
import { useMusicRoom } from '../hooks/useMusicRoom.js';
import { useMusic } from '../context/MusicContext.jsx';
import { api, resolveMediaUrl } from '../services/api.js';
import { formatDuration } from '../utils/format.js';
import { ArtworkImage } from '../components/ArtworkImage.jsx';
import { LyricsPanel } from '../components/LyricsPanel.jsx';

const VIBE_PRESETS = [
  'Hindi Bollywood',
  'Punjabi',
  'Bhojpuri',
  'Romantic',
  'Electronic',
  'English Pop',
];

export function ListeningRoomPage({ onRoomContextChange }) {
  const { roomId } = useParams();
  const navigate = useNavigate();
  const {
    user,
    tracks,
    recommendations,
    isPlaying,
    currentTime,
    duration,
    autoplayBlocked,
    unlockAudio,
  } = useMusic();

  const roomHook = useMusicRoom(roomId);
  const {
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
    requestPlay,
    respondSongRequest,
    setCoHost,
    transferHost,
    kickListener,
    updateRoomSettings,
    sendChat,
    sendReaction,
    hostPlay,
    hostPause,
    hostSeek,
    hostNext,
    addToQueue,
    removeFromQueue,
    reorderQueue,
    closeRoom,
    resync,
  } = roomHook;

  const [copied, setCopied] = useState(false);
  const [queueSearch, setQueueSearch] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [chatText, setChatText] = useState('');
  const [showLyrics, setShowLyrics] = useState(false);

  useEffect(() => {
    onRoomContextChange?.(roomHook);
    return () => onRoomContextChange?.(null);
  }, [roomState, isHost, connectionStatus]);

  useEffect(() => {
    if (!queueSearch.trim()) {
      setSearchResults(tracks.slice(0, 5));
      return;
    }
    let active = true;
    const timer = setTimeout(() => {
      api
        .get('/music/search', {
          params: { q: queueSearch.trim() },
        })
        .then(({ data }) => {
          if (active) setSearchResults((data.tracks || []).slice(0, 6));
        })
        .catch(() => {});
    }, 350);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [queueSearch, tracks]);

  const handleSendChat = async (e) => {
    e.preventDefault();
    const clean = chatText.trim();
    if (!clean) return;
    setChatText('');
    await sendChat(clean);
  };

  const copyInviteLink = () => {
    const url = `${window.location.origin}/room/${roomId}`;
    navigator.clipboard?.writeText(url);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  if (roomClosed) {
    return (
      <div className="p-8 max-w-lg mx-auto text-center space-y-4">
        <h2 className="text-xl font-bold text-[#F5F6F2]">Listening Room Closed</h2>
        <p className="text-sm text-[#929891]">The host has ended this listening session.</p>
        <button
          type="button"
          onClick={() => navigate('/')}
          className="px-5 py-2.5 rounded-full bg-[#C5F36A] text-[#090A0A] text-sm font-semibold cursor-pointer"
        >
          Back to Home
        </button>
      </div>
    );
  }

  if (error && !roomState) {
    return (
      <div className="p-8 max-w-lg mx-auto text-center space-y-4">
        <h2 className="text-xl font-bold text-[#F5F6F2]">Could Not Join Room</h2>
        <p className="text-sm text-[#F26B6B]">{error}</p>
        <button
          type="button"
          onClick={() => navigate('/rooms')}
          className="px-5 py-2.5 rounded-full bg-[#181B19] border border-[#282D29] text-[#F5F6F2] text-sm font-medium cursor-pointer"
        >
          Browse Rooms
        </button>
      </div>
    );
  }

  if (!roomState) {
    return (
      <div role="status" className="p-8 text-center text-sm text-[#929891]">
        Connecting to synchronized room <span className="text-[#C5F36A]">{roomId}</span>...
      </div>
    );
  }

  const { room, currentTrack, queue, listeners } = roomState;
  const connectedListeners = listeners.filter((l) => l.isConnected);
  const hostListener = listeners.find((l) => l.userId === room.hostId);
  const roomIsPlaying = room.playback?.status === 'playing' || isPlaying;
  const pct = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;

  const moveQueueItem = (idx, dir) => {
    const nextIdx = idx + dir;
    if (nextIdx < 0 || nextIdx >= queue.length) return;
    const ids = queue.map((q) => q.itemId);
    const [moved] = ids.splice(idx, 1);
    ids.splice(nextIdx, 0, moved);
    reorderQueue(ids);
  };

  return (
    <div className="p-4 sm:p-6 space-y-6 pb-16">
      {/* Room Header */}
      <section className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-[#282D29]">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#83D98A]/12 text-[#83D98A] text-[11px] font-semibold tracking-wide">
              <span className="w-1.5 h-1.5 rounded-full bg-[#83D98A]" />
              {connectionStatus === 'connected'
                ? `SYNCED • ${connectedListeners.length} LISTENING`
                : 'RECONNECTING...'}
            </span>
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#181B19] border border-[#282D29] text-[11px] text-[#929891]">
              {room.isPrivate ? <Lock className="w-3 h-3" /> : <Globe className="w-3 h-3" />}
              {room.isPrivate ? 'Private' : 'Public'}
            </span>
            <span className="px-2.5 py-0.5 rounded-full bg-[#181B19] border border-[#282D29] text-[11px] font-mono text-[#F5F6F2]">
              ID: {room.roomId}
            </span>
          </div>
          <h1 className="break-words text-2xl font-bold text-[#F5F6F2] tracking-tight">{room.name}</h1>
          <p className="text-xs text-[#929891]">
            Hosted by <span className="text-[#F5F6F2] font-medium">{hostListener?.displayName || 'Host'}</span>
            {isHost ? ' (You)' : ' • Listeners can add tracks to the shared queue'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={resync}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-full bg-[#181B19] hover:bg-[#222623] border border-[#282D29] text-xs font-medium text-[#929891] hover:text-[#F5F6F2] cursor-pointer"
            title="Resync clock"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Resync</span>
          </button>
          <button
            type="button"
            onClick={copyInviteLink}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#C5F36A] hover:bg-[#A9D94F] text-[#090A0A] text-xs font-semibold cursor-pointer"
          >
            {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copied ? 'Link Copied' : 'Invite Friends'}</span>
          </button>
          {isPrimaryHost ? (
            <button
              type="button"
              onClick={async () => {
                await closeRoom();
                navigate('/');
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-full bg-[#181B19] hover:bg-[#2A1818] border border-[#282D29] text-xs font-medium text-[#F26B6B] cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>End Room</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => navigate('/')}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-full bg-[#181B19] border border-[#282D29] text-xs font-medium text-[#929891] hover:text-[#F5F6F2] cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Leave</span>
            </button>
          )}
        </div>
      </section>

      {syncNotice && (
        <div className="px-3.5 py-2 rounded-[10px] bg-[#181B19] border border-[#C5F36A]/40 text-xs text-[#C5F36A]">
          {syncNotice}
        </div>
      )}

      {autoplayBlocked && (
        <div className="p-4 rounded-[12px] bg-[#181B19] border border-[#C5F36A]/60 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Volume1 className="w-5 h-5 text-[#C5F36A]" />
            <p className="text-xs sm:text-sm text-[#F5F6F2]">
              Tap Enable Audio to sync with the room’s live playback.
            </p>
          </div>
          <button
            type="button"
            onClick={unlockAudio}
            className="px-4 py-2 rounded-full bg-[#C5F36A] text-[#090A0A] text-xs font-semibold shrink-0 cursor-pointer"
          >
            Enable Audio
          </button>
        </div>
      )}

      {/* Main Lounge Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left/Center: Stage + Shared Queue */}
        <div className="min-w-0 lg:col-span-7 space-y-6">
          {/* Now Playing Stage */}
          <div className="bg-[#111313] border border-[#282D29] rounded-[16px] p-5 sm:p-6 space-y-5">
            {currentTrack ? (
              <>
                <div className="flex flex-col sm:flex-row sm:items-center gap-5">
                  <img
                    src={resolveMediaUrl(currentTrack.artworkUrl)}
                    alt={currentTrack.title}
                    className="w-36 h-36 sm:w-44 sm:h-44 rounded-[12px] object-cover bg-[#090A0A] border border-[#282D29] shrink-0"
                  />
                  <div className="min-w-0 flex-1 space-y-2">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-[#C5F36A]">
                      {isPlaying ? 'Now Playing Together' : 'Paused'}
                    </span>
                    <h2 className="text-xl sm:text-2xl font-bold text-[#F5F6F2] truncate">
                      {currentTrack.title}
                    </h2>
                    <p className="text-sm text-[#929891] truncate">{currentTrack.artist}</p>
                    <p className="text-xs text-[#929891]/80">
                      {currentTrack.album} • {currentTrack.language}
                    </p>

                    <div className="flex flex-wrap items-center gap-3 pt-2">
                      {isHost ? (
                        <>
                          <button
                            type="button"
                            onClick={() =>
                              roomIsPlaying
                                ? hostPause(currentTime)
                                : hostPlay(currentTrack.id, currentTime)
                            }
                            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#C5F36A] hover:bg-[#A9D94F] text-[#090A0A] text-xs font-semibold cursor-pointer"
                          >
                            {roomIsPlaying ? (
                              <>
                                <Pause className="w-4 h-4 fill-current" /> Pause
                              </>
                            ) : (
                              <>
                                <Play className="w-4 h-4 fill-current" /> Play
                              </>
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={hostNext}
                            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-[#181B19] hover:bg-[#222623] border border-[#282D29] text-xs font-medium text-[#F5F6F2] cursor-pointer"
                          >
                            <SkipForward className="w-4 h-4" /> Next
                          </button>
                        </>
                      ) : (
                        <span className="text-xs text-[#929891] bg-[#181B19] border border-[#282D29] px-3 py-1.5 rounded-full">
                          Host controls playback
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => setShowLyrics((v) => !v)}
                        className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border text-xs font-medium transition-colors cursor-pointer ${
                          showLyrics
                            ? 'bg-[#C5F36A]/15 border-[#C5F36A]/50 text-[#C5F36A]'
                            : 'bg-[#181B19] border-[#282D29] text-[#929891] hover:text-[#F5F6F2]'
                        }`}
                      >
                        <Mic2 className="w-3.5 h-3.5" />
                        <span>{showLyrics ? 'Hide Lyrics' : 'Lyrics'}</span>
                      </button>
                    </div>
                  </div>
                </div>

                {showLyrics && (
                  <div className="rounded-[12px] bg-[#090A0A]/70 border border-[#282D29] p-4">
                    <LyricsPanel track={currentTrack} currentTime={currentTime} maxHeightClass="max-h-[220px]" />
                  </div>
                )}

                {/* Synced Timeline */}
                <div className="space-y-1.5">
                  <input
                    aria-label="Room playback position"
                    type="range"
                    min={0}
                    max={duration || 100}
                    step={0.5}
                    value={Math.min(currentTime, duration || 100)}
                    onChange={(e) => isHost && hostSeek(Number(e.target.value))}
                    disabled={!isHost}
                    className="together-range w-full h-1.5 rounded-full"
                    style={{
                      background: `linear-gradient(to right, #C5F36A ${pct}%, #282D29 ${pct}%)`,
                    }}
                  />
                  <div className="flex justify-between text-xs text-[#929891] tabular-nums">
                    <span>{formatDuration(currentTime)}</span>
                    <span>{formatDuration(duration)}</span>
                  </div>
                </div>
              </>
            ) : (
              <div className="py-10 text-center space-y-3">
                <p className="text-base font-semibold text-[#F5F6F2]">No track playing yet</p>
                <p className="text-xs text-[#929891]">
                  Add a song from the queue panel or press Play to start listening together.
                </p>
                {isHost && queue.length > 0 && (
                  <button
                    type="button"
                    onClick={() => hostPlay()}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#C5F36A] hover:bg-[#A9D94F] text-[#090A0A] text-xs font-semibold cursor-pointer"
                  >
                    <Play className="w-4 h-4 fill-current" />
                    <span>Play Up Next</span>
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Song Requests (when any pending) */}
          {songRequests.length > 0 && (
            <div className="bg-[#111313] border border-[#C5F36A]/35 rounded-[16px] p-4 sm:p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm sm:text-base font-semibold text-[#F5F6F2] flex items-center gap-2">
                  <Hand className="w-4 h-4 text-[#C5F36A]" />
                  <span>Song Requests ({songRequests.length})</span>
                </h3>
                <span className="text-[11px] text-[#929891]">
                  {isHost ? 'Approve to play now' : 'Waiting for host'}
                </span>
              </div>
              <div className="space-y-2">
                {songRequests.map((reqItem) => (
                  <div
                    key={reqItem.requestId}
                    className="flex items-center gap-3 p-2.5 rounded-[10px] bg-[#181B19] border border-[#282D29]/70"
                  >
                    <ArtworkImage
                      src={reqItem.track.artworkUrl}
                      alt={reqItem.track.title}
                      className="w-10 h-10 rounded-[6px] object-cover shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-[13px] font-medium text-[#F5F6F2] truncate">
                        {reqItem.track.title}
                      </p>
                      <p className="text-[11.5px] text-[#929891] truncate">
                        Requested by {reqItem.requestedByName}
                      </p>
                    </div>
                    {isHost ? (
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => respondSongRequest(reqItem.requestId, true)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-[#C5F36A] hover:bg-[#A9D94F] text-[#090A0A] text-[11px] font-semibold cursor-pointer"
                          title="Play requested song"
                        >
                          <Play className="w-3 h-3 fill-current" />
                          <span>Play</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => respondSongRequest(reqItem.requestId, false)}
                          className="p-1.5 rounded-full bg-[#111313] hover:bg-[#2A1818] text-[#929891] hover:text-[#F26B6B] border border-[#282D29] cursor-pointer"
                          title="Dismiss request"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ) : (
                      <span className="px-2.5 py-1 rounded-full bg-[#111313] border border-[#282D29] text-[11px] text-[#929891] shrink-0">
                        Pending
                      </span>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Shared Queue */}
          <div className="bg-[#111313] border border-[#282D29] rounded-[16px] p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-base font-semibold text-[#F5F6F2]">
                Shared Queue ({queue.length})
              </h3>
              <span className="text-xs text-[#929891]">
                {isHost ? 'You can reorder or remove' : 'You can add or remove your songs'}
              </span>
            </div>

            {queue.length === 0 ? (
              <p className="text-xs text-[#929891] py-4 text-center">
                Queue is empty. Add tracks from the panel on the right.
              </p>
            ) : (
              <div className="space-y-2">
                {queue.map((item, idx) => {
                  const canRemove = isHost || (user?.userId && item.addedBy === user.userId);
                  return (
                    <div
                      key={item.itemId}
                      className="flex items-center gap-2.5 sm:gap-3 p-2.5 rounded-[10px] bg-[#181B19] border border-[#282D29]/70"
                    >
                      <span className="text-xs text-[#929891] w-4 text-center tabular-nums shrink-0">
                        {idx + 1}
                      </span>
                      <ArtworkImage
                        src={item.track.artworkUrl}
                        alt={item.track.title}
                        className="w-10 h-10 rounded-[6px] object-cover shrink-0"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="text-[13px] font-medium text-[#F5F6F2] truncate">
                          {item.track.title}
                        </p>
                        <p className="text-[11.5px] text-[#929891] truncate">
                          {item.track.artist} • Added by {item.addedByName}
                        </p>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        {isHost && (
                          <>
                            <button
                              type="button"
                              onClick={() => moveQueueItem(idx, -1)}
                              disabled={idx === 0}
                              className="p-1.5 text-[#929891] hover:text-[#F5F6F2] disabled:opacity-30 cursor-pointer"
                              title="Move up"
                            >
                              <ArrowUp className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => moveQueueItem(idx, 1)}
                              disabled={idx === queue.length - 1}
                              className="p-1.5 text-[#929891] hover:text-[#F5F6F2] disabled:opacity-30 cursor-pointer"
                              title="Move down"
                            >
                              <ArrowDown className="w-3.5 h-3.5" />
                            </button>
                          </>
                        )}
                        {canRemove && (
                          <button
                            type="button"
                            onClick={() => removeFromQueue(item.itemId)}
                            className="p-1.5 text-[#929891] hover:text-[#F26B6B] cursor-pointer"
                            title="Delete from queue"
                            aria-label={`Delete ${item.track.title} from queue`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Right Column: Listeners + Add to Queue */}
        <div className="min-w-0 lg:col-span-5 space-y-6">
          {/* Room Vibe & Auto-DJ */}
          <div className="bg-[#111313] border border-[#282D29] rounded-[16px] p-4 sm:p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm sm:text-base font-semibold text-[#F5F6F2] flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-[#C5F36A]" />
                  <span>Auto-DJ & Room Vibe</span>
                </h3>
                <p className="text-[11px] text-[#929891]">
                  Auto-play matching tracks when queue empties
                </p>
              </div>
              {isHost ? (
                <button
                  type="button"
                  onClick={() =>
                    updateRoomSettings({
                      autoDj: !room.autoDj,
                      vibe: room.vibe || 'Hindi Bollywood',
                    })
                  }
                  className={`px-3 py-1.5 rounded-full text-xs font-semibold transition-colors cursor-pointer shrink-0 ${
                    room.autoDj
                      ? 'bg-[#C5F36A] text-[#090A0A]'
                      : 'bg-[#181B19] border border-[#282D29] text-[#929891]'
                  }`}
                >
                  {room.autoDj ? 'Auto-DJ ON' : 'Auto-DJ OFF'}
                </button>
              ) : (
                <span className="px-2.5 py-1 rounded-full bg-[#181B19] border border-[#282D29] text-[11px] text-[#929891]">
                  {room.autoDj ? `Auto-DJ: ${room.vibe || 'Hindi'}` : 'Auto-DJ OFF'}
                </span>
              )}
            </div>
            {isHost && (
              <div className="flex flex-wrap gap-1.5">
                {VIBE_PRESETS.map((vibeName) => {
                  const active = (room.vibe || 'Hindi Bollywood') === vibeName;
                  return (
                    <button
                      key={vibeName}
                      type="button"
                      onClick={() => updateRoomSettings({ autoDj: Boolean(room.autoDj), vibe: vibeName })}
                      className={`px-2.5 py-1 rounded-full text-[11px] font-medium transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#C5F36A]/15 text-[#C5F36A] border border-[#C5F36A]/40'
                          : 'bg-[#181B19] text-[#929891] hover:text-[#F5F6F2] border border-[#282D29]'
                      }`}
                    >
                      {vibeName}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Friends Listening */}
          <div className="bg-[#111313] border border-[#282D29] rounded-[16px] p-4 sm:p-5 space-y-3.5">
            <h3 className="text-base font-semibold text-[#F5F6F2]">
              Listeners ({connectedListeners.length})
            </h3>
            <div className="space-y-2">
              {listeners.map((l) => {
                const isRoomOwner = l.userId === room.hostId;
                const isCoHost = Array.isArray(room.coHostIds) && room.coHostIds.includes(l.userId);
                return (
                  <div
                    key={l.userId}
                    className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-[10px] bg-[#181B19]"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-8 h-8 rounded-full bg-[#C5F36A]/15 text-[#C5F36A] flex items-center justify-center text-xs font-bold shrink-0">
                        {l.avatar || l.displayName?.slice(0, 2).toUpperCase()}
                      </div>
                      <div className="min-w-0">
                        <p className="text-[13px] font-medium text-[#F5F6F2] truncate">
                          {l.displayName}
                        </p>
                        <p className="text-[11px] text-[#929891]">
                          {l.isConnected ? 'Listening live' : 'Disconnected'}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {isRoomOwner ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#C5F36A]/15 text-[#C5F36A] text-[11px] font-semibold">
                          <Crown className="w-3 h-3" /> Host
                        </span>
                      ) : (
                        <>
                          {isCoHost && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#83D98A]/15 text-[#83D98A] text-[11px] font-semibold">
                              <ShieldCheck className="w-3 h-3" /> Co-Host
                            </span>
                          )}
                          {isPrimaryHost && l.isConnected && (
                            <>
                              <button
                                type="button"
                                onClick={() => setCoHost(l.userId, !isCoHost)}
                                className="px-2 py-1 rounded-full bg-[#111313] hover:bg-[#222623] border border-[#282D29] text-[10.5px] text-[#F5F6F2] cursor-pointer"
                                title={isCoHost ? 'Remove Co-Host' : 'Promote to Co-Host'}
                              >
                                {isCoHost ? 'Remove Co-Host' : '+ Co-Host'}
                              </button>
                              <button
                                type="button"
                                onClick={() => transferHost(l.userId)}
                                className="px-2 py-1 rounded-full bg-[#111313] hover:bg-[#C5F36A] text-[#929891] hover:text-[#090A0A] border border-[#282D29] text-[10.5px] font-medium cursor-pointer"
                                title="Transfer Host Ownership"
                              >
                                Make Host
                              </button>
                              <button
                                type="button"
                                onClick={() => kickListener(l.userId)}
                                className="px-2 py-1 rounded-full bg-[#111313] hover:bg-[#2A1818] text-[#929891] hover:text-[#F26B6B] border border-[#282D29] text-[10.5px] cursor-pointer"
                                title="Remove listener from room"
                              >
                                Kick
                              </button>
                            </>
                          )}
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Quick Add to Shared Queue */}
          <div className="bg-[#111313] border border-[#282D29] rounded-[16px] p-5 space-y-3.5">
            <h3 className="text-base font-semibold text-[#F5F6F2]">Add Songs to Queue</h3>
            <div className="relative">
              <Search className="w-4 h-4 text-[#929891] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={queueSearch}
                onChange={(e) => setQueueSearch(e.target.value)}
                placeholder="Search songs or paste YouTube link..."
                className="w-full bg-[#181B19] border border-[#282D29] focus:border-[#C5F36A] rounded-[10px] pl-9 pr-3 py-2 text-xs text-[#F5F6F2] placeholder-[#929891] focus:outline-none"
              />
            </div>

            <div className="space-y-1.5 max-h-[260px] overflow-y-auto">
              {searchResults.map((t) => {
                const queuedItem = queue.find((q) => q.track.id === t.id);
                const canDeleteQueued =
                  queuedItem &&
                  (isHost || (user?.userId && queuedItem.addedBy === user.userId));
                const alreadyRequested =
                  !isHost &&
                  songRequests.some(
                    (r) => r.track.id === t.id && r.requestedBy === user?.userId
                  );
                return (
                  <div
                    key={t.id}
                    className="flex items-center gap-2.5 p-2 rounded-[10px] hover:bg-[#181B19] transition-colors"
                  >
                    <ArtworkImage
                      src={t.artworkUrl}
                      alt={t.title}
                      className="w-9 h-9 rounded-[6px] object-cover shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-[12.5px] font-medium text-[#F5F6F2] truncate">{t.title}</p>
                      <p className="text-[11px] text-[#929891] truncate">{t.artist}</p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {isHost ? (
                        <button
                          type="button"
                          onClick={() => hostPlay(t.id, 0)}
                          className="p-1.5 rounded-lg text-[#929891] hover:text-[#C5F36A] cursor-pointer"
                          title="Play now in room"
                        >
                          <Play className="w-3.5 h-3.5 fill-current" />
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => requestPlay(t.id)}
                          disabled={alreadyRequested}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-[#181B19] hover:bg-[#222623] disabled:opacity-50 text-[#C5F36A] border border-[#282D29] text-[11px] font-medium transition-colors cursor-pointer"
                          title="Request host to play this song"
                        >
                          <Hand className="w-3 h-3" />
                          <span className="hidden sm:inline">
                            {alreadyRequested ? 'Requested' : 'Request'}
                          </span>
                        </button>
                      )}
                      {canDeleteQueued ? (
                        <button
                          type="button"
                          onClick={() => removeFromQueue(queuedItem.itemId)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#2A1818] hover:bg-[#F26B6B] text-[#F26B6B] hover:text-[#090A0A] border border-[#F26B6B]/40 text-[11px] font-medium transition-colors cursor-pointer"
                          title="Remove from queue"
                        >
                          <Trash2 className="w-3 h-3" />
                          <span>Delete</span>
                        </button>
                      ) : queuedItem ? (
                        <span className="px-2.5 py-1 rounded-full bg-[#181B19] border border-[#282D29] text-[11px] text-[#929891]">
                          In Queue
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => addToQueue(t.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#181B19] hover:bg-[#C5F36A] text-[#F5F6F2] hover:text-[#090A0A] border border-[#282D29] text-[11px] font-medium transition-colors cursor-pointer"
                        >
                          <Plus className="w-3 h-3" /> Add
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Real-Time Recommended Next */}
          {recommendations.length > 0 && (
            <div className="bg-[#111313] border border-[#282D29] rounded-[16px] p-5 space-y-3">
              <div>
                <h3 className="text-base font-semibold text-[#F5F6F2]">Recommended Next</h3>
                <p className="text-[11px] text-[#929891]">Live picks based on this room&apos;s vibe</p>
              </div>
              <div className="space-y-1.5 max-h-[220px] overflow-y-auto">
                {recommendations.slice(0, 5).map((t) => (
                  <div
                    key={t.id}
                    className="flex items-center gap-2.5 p-2 rounded-[10px] hover:bg-[#181B19] transition-colors"
                  >
                    <ArtworkImage
                      src={t.artworkUrl}
                      alt={t.title}
                      className="w-9 h-9 rounded-[6px] object-cover shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-[12.5px] font-medium text-[#F5F6F2] truncate">{t.title}</p>
                      <p className="text-[11px] text-[#929891] truncate">{t.artist}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => addToQueue(t.id)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#181B19] hover:bg-[#C5F36A] text-[#F5F6F2] hover:text-[#090A0A] border border-[#282D29] text-[11px] font-medium transition-colors cursor-pointer"
                    >
                      <Plus className="w-3 h-3" /> Queue
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
          {/* Live Room Chat & Reactions */}
          <div className="bg-[#111313] border border-[#282D29] rounded-[16px] p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-[#F5F6F2] flex items-center gap-2">
                <MessageCircle className="w-4 h-4 text-[#C5F36A]" />
                <span>Room Chat</span>
              </h3>
              <div className="flex items-center gap-1">
                {['🔥', '❤️', '🎵', '👏'].map((emoji) => (
                  <button
                    key={emoji}
                    type="button"
                    onClick={() => sendReaction(emoji)}
                    className="w-7 h-7 rounded-full bg-[#181B19] hover:bg-[#222623] border border-[#282D29] text-xs flex items-center justify-center transition-transform active:scale-90 cursor-pointer"
                    title={`React ${emoji}`}
                  >
                    {emoji}
                  </button>
                ))}
              </div>
            </div>

            {reactions.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {reactions.slice(-5).map((rx) => (
                  <span
                    key={rx.id}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#C5F36A]/15 text-[#F5F6F2] text-[11px]"
                  >
                    <span>{rx.emoji}</span>
                    <span className="text-[#929891]">{rx.displayName}</span>
                  </span>
                ))}
              </div>
            )}

            <div className="space-y-2 max-h-[180px] overflow-y-auto pr-1">
              {messages.length === 0 ? (
                <p className="text-xs text-[#929891] py-3 text-center">
                  Say hello or send a reaction to listeners in this room.
                </p>
              ) : (
                messages.map((m) => (
                  <div key={m.id} className="text-xs leading-relaxed">
                    <span className="font-semibold text-[#C5F36A]">{m.displayName}: </span>
                    <span className="text-[#F5F6F2] break-words">{m.text}</span>
                  </div>
                ))
              )}
            </div>

            <form onSubmit={handleSendChat} className="flex items-center gap-2">
              <input
                type="text"
                value={chatText}
                onChange={(e) => setChatText(e.target.value)}
                maxLength={300}
                placeholder="Message room..."
                className="flex-1 bg-[#181B19] border border-[#282D29] focus:border-[#C5F36A] rounded-[10px] px-3 py-2 text-xs text-[#F5F6F2] placeholder-[#929891] focus:outline-none"
              />
              <button
                type="submit"
                disabled={!chatText.trim()}
                className="p-2 rounded-[10px] bg-[#C5F36A] hover:bg-[#A9D94F] disabled:opacity-40 text-[#090A0A] cursor-pointer"
                aria-label="Send message"
              >
                <Send className="w-3.5 h-3.5" />
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
