import { ModalSurface } from './ModalSurface.jsx';
import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Shuffle,
  Repeat,
  Heart,
  Volume2,
  VolumeX,
  ListMusic,
  Radio,
  ChevronDown,
  Loader2,
  AlertCircle,
  Volume1,
  Moon,
} from 'lucide-react';
import { useMusic } from '../context/MusicContext.jsx';
import { resolveMediaUrl } from '../services/api.js';
import { formatDuration } from '../utils/format.js';
import { ArtworkImage } from './ArtworkImage.jsx';

export function MusicPlayer({ onToggleQueue, roomControls = null }) {
  const {
    currentTrack,
    isPlaying,
    isBuffering,
    audioError,
    autoplayBlocked,
    unlockAudio,
    currentTime,
    duration,
    volume,
    setVolume,
    isMuted,
    toggleMute,
    shuffle,
    setShuffle,
    repeat,
    setRepeat,
    isFavourite,
    toggleFavourite,
    toggleSoloPlayPause,
    seekSolo,
    playNextSolo,
    playPrevSolo,
    isRoomMode,
    activeRoomId,
    sleepMinutesLeft,
    setSleepTimer,
  } = useMusic();

  const [expandedMobile, setExpandedMobile] = useState(false);

  const cycleSleepTimer = () => {
    if (!sleepMinutesLeft) setSleepTimer(15);
    else if (sleepMinutesLeft <= 15) setSleepTimer(30);
    else if (sleepMinutesLeft <= 30) setSleepTimer(60);
    else setSleepTimer(0);
  };

  const track = roomControls?.currentTrack || currentTrack;
  const effectiveIsPlaying = isRoomMode && roomControls
    ? roomControls.playbackStatus === 'playing' || isPlaying
    : isPlaying;
  const isFav = track ? isFavourite(track.id) : false;
  const canControl = !isRoomMode || roomControls?.isHost;

  const handlePlayPause = () => {
    if (isRoomMode && roomControls) {
      if (!roomControls.isHost) return;
      if (effectiveIsPlaying) roomControls.hostPause(currentTime);
      else roomControls.hostPlay(track?.id, currentTime);
    } else {
      toggleSoloPlayPause();
    }
  };

  const handleSeek = (e) => {
    const val = Number(e.target.value);
    if (isRoomMode && roomControls) {
      if (roomControls.isHost) roomControls.hostSeek(val);
    } else {
      seekSolo(val);
    }
  };

  const handleNext = () => {
    if (isRoomMode && roomControls) {
      if (roomControls.isHost) roomControls.hostNext();
    } else {
      playNextSolo();
    }
  };

  const handlePrev = () => {
    if (isRoomMode && roomControls) {
      if (!roomControls.isHost) return;
      if (currentTime > 4 || !roomControls.hostPrev) {
        roomControls.hostSeek(0);
      } else {
        roomControls.hostPrev();
      }
    } else {
      playPrevSolo();
    }
  };

  const pct = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;

  return (
    <>
      {/* Autoplay / Error floating bar if needed */}
      {(autoplayBlocked || audioError) && (
        <div className="fixed bottom-[134px] lg:bottom-[88px] left-1/2 -translate-x-1/2 z-40 px-4 py-2 rounded-full bg-[#181B19] border border-[#C5F36A]/50 shadow-xl flex items-center gap-3 max-w-[92vw]">
          {autoplayBlocked ? (
            <>
              <Volume1 className="w-4 h-4 text-[#C5F36A]" />
              <span className="text-xs text-[#F5F6F2]">Browser paused synced audio</span>
              <button
                type="button"
                onClick={unlockAudio}
                className="px-3 py-1 rounded-full bg-[#C5F36A] text-[#090A0A] text-xs font-semibold cursor-pointer"
              >
                Enable Audio
              </button>
            </>
          ) : (
            <>
              <AlertCircle className="w-4 h-4 text-[#F26B6B]" />
              <span className="text-xs text-[#F5F6F2]">{audioError}</span>
            </>
          )}
        </div>
      )}

      {/* Fixed Bottom Player Bar (Desktop + Mobile MiniPlayer) */}
      <div className="fixed bottom-[60px] lg:bottom-0 left-0 right-0 z-30 bg-[#111313]/95 backdrop-blur-md border-t border-[#282D29] px-3 sm:px-5 h-[68px] lg:h-[80px] flex items-center justify-between gap-3">
        {/* LEFT: Track Info */}
        <div
          className="relative flex items-center gap-3 min-w-0 flex-1 lg:flex-none lg:w-[270px] cursor-pointer lg:cursor-default"
        >
          {track ? (
            <>
              <ArtworkImage
                src={track.artworkUrl}
                alt={track.title}
                className="w-11 h-11 rounded-[8px] object-cover bg-[#181B19] shrink-0"
              />
              <div className="min-w-0 flex-1">
                <p className="text-[13.5px] font-semibold text-[#F5F6F2] truncate">
                  {track.title}
                </p>
                <p className="text-[12px] text-[#929891] truncate">{track.artist}</p>
              </div>
              <button type="button" aria-label="Expand player" onClick={() => setExpandedMobile(true)}
                className="absolute inset-0 lg:hidden rounded-lg" />
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  toggleFavourite(track);
                }}
                className={`relative hidden sm:inline-flex p-1.5 rounded-full transition-colors cursor-pointer ${
                  isFav ? 'text-[#C5F36A]' : 'text-[#929891] hover:text-[#F5F6F2]'
                }`}
                aria-label="Toggle favourite"
              >
                <Heart className="w-4 h-4" fill={isFav ? '#C5F36A' : 'none'} />
              </button>
            </>
          ) : (
            <div className="text-xs text-[#929891]">No track loaded</div>
          )}
        </div>

        {/* CENTER: Controls + Progress (Desktop) */}
        <div className="hidden lg:flex flex-col items-center justify-center flex-1 max-w-[540px] gap-1.5">
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => setShuffle((s) => !s)}
              disabled={isRoomMode}
              className={`p-1 transition-colors cursor-pointer disabled:opacity-30 ${
                shuffle ? 'text-[#C5F36A]' : 'text-[#929891] hover:text-[#F5F6F2]'
              }`}
              title="Shuffle"
            >
              <Shuffle className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={handlePrev}
              disabled={!canControl || !track}
              className="p-1 text-[#929891] hover:text-[#F5F6F2] disabled:opacity-30 transition-colors cursor-pointer"
              title="Previous"
            >
              <SkipBack className="w-[18px] h-[18px]" />
            </button>
            <button
              type="button"
              onClick={handlePlayPause}
              disabled={!canControl || !track}
              className="w-9 h-9 rounded-full bg-[#C5F36A] hover:bg-[#A9D94F] disabled:opacity-40 text-[#090A0A] flex items-center justify-center transition-transform active:scale-95 cursor-pointer"
              title={effectiveIsPlaying ? 'Pause' : 'Play'}
            >
              {isBuffering ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : effectiveIsPlaying ? (
                <Pause className="w-4 h-4 fill-current" />
              ) : (
                <Play className="w-4 h-4 fill-current ml-0.5" />
              )}
            </button>
            <button
              type="button"
              onClick={handleNext}
              disabled={!canControl || !track}
              className="p-1 text-[#929891] hover:text-[#F5F6F2] disabled:opacity-30 transition-colors cursor-pointer"
              title="Next"
            >
              <SkipForward className="w-[18px] h-[18px]" />
            </button>
            <button
              type="button"
              onClick={() => setRepeat((r) => (r === 'off' ? 'all' : r === 'all' ? 'one' : 'off'))}
              disabled={isRoomMode}
              className={`p-1 transition-colors cursor-pointer disabled:opacity-30 ${
                repeat !== 'off' ? 'text-[#C5F36A]' : 'text-[#929891] hover:text-[#F5F6F2]'
              }`}
              title={`Repeat: ${repeat}`}
            >
              <Repeat className="w-4 h-4" />
            </button>
          </div>

          <div className="w-full flex items-center gap-2.5">
            <span className="text-[11px] text-[#929891] tabular-nums w-9 text-right">
              {formatDuration(currentTime)}
            </span>
            <input
              type="range"
              min={0}
              max={duration || 100}
              step={0.5}
              value={Math.min(currentTime, duration || 100)}
              onChange={handleSeek}
              disabled={!canControl || !track}
              className="together-range flex-1 h-1 rounded-full"
              style={{
                background: `linear-gradient(to right, #C5F36A ${pct}%, #282D29 ${pct}%)`,
              }}
              aria-label="Seek progress"
            />
            <span className="text-[11px] text-[#929891] tabular-nums w-9">
              {formatDuration(duration)}
            </span>
          </div>
        </div>

        {/* MOBILE Mini Play/Pause */}
        <div className="flex lg:hidden items-center gap-2">
          <button type="button" aria-label="Open queue" onClick={onToggleQueue} className="p-2 text-[#929891]">
            <ListMusic className="w-5 h-5" />
          </button>
          <button
            type="button"
            onClick={handlePlayPause}
            disabled={!canControl || !track}
            className="w-9 h-9 rounded-full bg-[#C5F36A] text-[#090A0A] flex items-center justify-center disabled:opacity-40"
            aria-label={effectiveIsPlaying ? 'Pause' : 'Play'}
          >
            {isBuffering ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : effectiveIsPlaying ? (
              <Pause className="w-4 h-4 fill-current" />
            ) : (
              <Play className="w-4 h-4 fill-current ml-0.5" />
            )}
          </button>
        </div>

        {/* RIGHT: Volume, Queue, Room shortcut */}
        <div className="hidden lg:flex items-center justify-end gap-3 w-[270px]">
          {activeRoomId && (
            <Link
              to={`/room/${activeRoomId}`}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#C5F36A]/12 text-[#C5F36A] text-[11.5px] font-medium hover:bg-[#C5F36A]/20 transition-colors"
            >
              <Radio className="w-3.5 h-3.5" />
              <span>Room</span>
            </Link>
          )}
          <button
            type="button"
            onClick={cycleSleepTimer}
            className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-xs transition-colors cursor-pointer ${
              sleepMinutesLeft > 0
                ? 'bg-[#C5F36A]/15 text-[#C5F36A]'
                : 'text-[#929891] hover:text-[#F5F6F2]'
            }`}
            title={sleepMinutesLeft > 0 ? `Sleep timer: ${sleepMinutesLeft}m left (click to cycle)` : 'Sleep Timer (15m / 30m / 60m)'}
          >
            <Moon className="w-4 h-4" />
            {sleepMinutesLeft > 0 && <span className="tabular-nums font-medium">{sleepMinutesLeft}m</span>}
          </button>
          <button
            type="button"
            onClick={onToggleQueue}
            className="p-1.5 rounded-lg text-[#929891] hover:text-[#F5F6F2] transition-colors cursor-pointer"
            title="Queue"
          >
            <ListMusic className="w-[18px] h-[18px]" />
          </button>
          <div className="flex items-center gap-2 w-28">
            <button
              type="button"
              onClick={toggleMute}
              className="text-[#929891] hover:text-[#F5F6F2] cursor-pointer"
              aria-label="Mute"
            >
              {isMuted || volume === 0 ? (
                <VolumeX className="w-4 h-4" />
              ) : (
                <Volume2 className="w-4 h-4" />
              )}
            </button>
            <input
              type="range"
              min={0}
              max={1}
              step={0.02}
              value={isMuted ? 0 : volume}
              onChange={(e) => setVolume(Number(e.target.value))}
              className="together-range flex-1 h-1 rounded-full"
              style={{
                background: `linear-gradient(to right, #C5F36A ${(isMuted ? 0 : volume) * 100}%, #282D29 ${(isMuted ? 0 : volume) * 100}%)`,
              }}
              aria-label="Volume"
            />
          </div>
        </div>
      </div>

      {/* MOBILE EXPANDED FULL-SCREEN PLAYER */}
      {expandedMobile && track && (
        <ModalSurface label="Now playing" onClose={() => setExpandedMobile(false)} className="w-screen max-w-full h-dvh max-h-dvh overflow-y-auto bg-[#090A0A] text-inherit flex flex-col justify-between gap-4 p-5">
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={() => setExpandedMobile(false)}
              className="p-2 rounded-full bg-[#181B19] text-[#F5F6F2]"
              aria-label="Close player"
            >
              <ChevronDown className="w-5 h-5" />
            </button>
            <span className="text-xs font-semibold uppercase tracking-widest text-[#929891]">
              {isRoomMode ? 'Synced Room' : 'Now Playing'}
            </span>
            {activeRoomId ? (
              <Link
                aria-label="Open listening room"
                to={`/room/${activeRoomId}`}
                onClick={() => setExpandedMobile(false)}
                className="p-2 rounded-full bg-[#C5F36A]/15 text-[#C5F36A]"
              >
                <Radio className="w-5 h-5" />
              </Link>
            ) : (
              <div className="w-9" />
            )}
          </div>

          <div className="my-auto space-y-6">
            <div className="aspect-square max-w-[320px] mx-auto rounded-[16px] overflow-hidden border border-[#282D29]">
              <ArtworkImage
                src={track.artworkUrl}
                alt={track.title}
                className="w-full h-full object-cover"
              />
            </div>

            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h2 className="text-xl font-bold text-[#F5F6F2] truncate">{track.title}</h2>
                <p className="text-sm text-[#929891] truncate">{track.artist}</p>
              </div>
              <button
                type="button"
                onClick={() => toggleFavourite(track)}
                className={isFav ? 'text-[#C5F36A]' : 'text-[#929891]'}
                aria-label="Toggle favourite"
              >
                <Heart className="w-6 h-6" fill={isFav ? '#C5F36A' : 'none'} />
              </button>
            </div>

            <div className="space-y-2">
              <input
                type="range"
                min={0}
                max={duration || 100}
                step={0.5}
                value={Math.min(currentTime, duration || 100)}
                aria-label="Seek"
                onChange={handleSeek}
                disabled={!canControl}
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

            <div className="flex items-center justify-center gap-8">
              <button
                type="button"
                aria-label="Previous track"
                onClick={handlePrev}
                disabled={!canControl}
                className="p-2 text-[#F5F6F2] disabled:opacity-30"
              >
                <SkipBack className="w-7 h-7" />
              </button>
              <button
                type="button"
                aria-label={effectiveIsPlaying ? "Pause" : "Play"}
                onClick={handlePlayPause}
                disabled={!canControl}
                className="w-16 h-16 rounded-full bg-[#C5F36A] text-[#090A0A] flex items-center justify-center disabled:opacity-40"
              >
                {effectiveIsPlaying ? (
                  <Pause className="w-7 h-7 fill-current" />
                ) : (
                  <Play className="w-7 h-7 fill-current ml-0.5" />
                )}
              </button>
              <button
                type="button"
                aria-label="Next track"
                onClick={handleNext}
                disabled={!canControl}
                className="p-2 text-[#F5F6F2] disabled:opacity-30"
              >
                <SkipForward className="w-7 h-7" />
              </button>
            </div>
          </div>

          <div className="flex items-center gap-3 pt-2">
            <Volume2 className="w-4 h-4 text-[#929891]" />
            <input
              type="range"
              min={0}
              max={1}
              aria-label="Volume"
              step={0.02}
              value={isMuted ? 0 : volume}
              onChange={(e) => setVolume(Number(e.target.value))}
              className="together-range flex-1 h-1 rounded-full"
              style={{
                background: `linear-gradient(to right, #C5F36A ${(isMuted ? 0 : volume) * 100}%, #282D29 ${(isMuted ? 0 : volume) * 100}%)`,
              }}
            />
            <button
              type="button"
              onClick={cycleSleepTimer}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs border ${
                sleepMinutesLeft > 0
                  ? 'bg-[#C5F36A]/15 border-[#C5F36A]/40 text-[#C5F36A]'
                  : 'bg-[#181B19] border-[#282D29] text-[#929891]'
              }`}
            >
              <Moon className="w-3.5 h-3.5" />
              <span>{sleepMinutesLeft > 0 ? `${sleepMinutesLeft}m` : 'Sleep'}</span>
            </button>
          </div>
        </ModalSurface>
      )}
    </>
  );
}
