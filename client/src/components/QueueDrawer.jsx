import { ModalSurface } from './ModalSurface.jsx';
import React from 'react';
import { X, Play, Plus, Sparkles, ListMusic } from 'lucide-react';
import { useMusic } from '../context/MusicContext.jsx';
import { resolveMediaUrl } from '../services/api.js';

export function QueueDrawer({ open, onClose, roomContext }) {
  const {
    currentTrack,
    soloQueue,
    recommendations,
    playSoloTrack,
    isRoomMode,
  } = useMusic();

  if (!open) return null;

  const roomQueue = roomContext?.roomState?.queue || [];
  const upNext = isRoomMode ? roomQueue.map((q) => q.track) : soloQueue;

  return (
    <ModalSurface label="Queue" onClose={onClose} className="ml-auto w-full max-w-sm h-dvh max-h-dvh bg-[#111313] text-inherit backdrop:bg-black/60">
      <div className="w-full max-w-sm bg-[#111313] border-l border-[#282D29] h-full flex flex-col">
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#282D29]">
          <div className="flex items-center gap-2">
            <ListMusic className="w-4 h-4 text-[#C5F36A]" />
            <h2 className="text-sm font-bold text-[#F5F6F2]">
              {isRoomMode ? 'Room Queue & Picks' : 'Queue & Recommended'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-[#929891] hover:text-[#F5F6F2] cursor-pointer"
            aria-label="Close queue"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-6">
          {currentTrack && (
            <div className="space-y-2">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#929891]">
                Now Playing
              </p>
              <div className="flex items-center gap-3 p-2.5 rounded-[10px] bg-[#181B19] border border-[#C5F36A]/30">
                <img
                  src={resolveMediaUrl(currentTrack.artworkUrl)}
                  alt={currentTrack.title}
                  className="w-10 h-10 rounded-[6px] object-cover shrink-0"
                />
                <div className="min-w-0 flex-1">
                  <p className="text-[13px] font-semibold text-[#C5F36A] truncate">
                    {currentTrack.title}
                  </p>
                  <p className="text-[11.5px] text-[#929891] truncate">{currentTrack.artist}</p>
                </div>
              </div>
            </div>
          )}

          <div className="space-y-2">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#929891]">
              Up Next ({upNext.length})
            </p>
            {upNext.length === 0 ? (
              <p className="text-xs text-[#929891] py-2">Queue is empty.</p>
            ) : (
              <div className="space-y-1.5">
                {upNext.slice(0, 10).map((t, i) => (
                  <div
                    key={`${t.id}-${i}`}
                    onClick={() => !isRoomMode && playSoloTrack(t, soloQueue)}
                    className={`flex items-center gap-2.5 p-2 rounded-[10px] hover:bg-[#181B19] ${
                      !isRoomMode ? 'cursor-pointer' : ''
                    }`}
                  >
                    <img
                      src={resolveMediaUrl(t.artworkUrl)}
                      alt={t.title}
                      className="w-9 h-9 rounded-[6px] object-cover shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-[12.5px] font-medium text-[#F5F6F2] truncate">{t.title}</p>
                      <p className="text-[11px] text-[#929891] truncate">{t.artist}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="space-y-2">
            <div className="flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-[#C5F36A]" />
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#929891]">
                Recommended Next
              </p>
            </div>
            <div className="space-y-1.5">
              {recommendations.slice(0, 8).map((t) => (
                <div
                  key={t.id}
                  className="flex items-center gap-2.5 p-2 rounded-[10px] hover:bg-[#181B19] transition-colors"
                >
                  <img
                    src={resolveMediaUrl(t.artworkUrl)}
                    alt={t.title}
                    className="w-9 h-9 rounded-[6px] object-cover shrink-0"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-[12.5px] font-medium text-[#F5F6F2] truncate">{t.title}</p>
                    <p className="text-[11px] text-[#929891] truncate">{t.artist}</p>
                  </div>
                  {isRoomMode && roomContext ? (
                    <button
                      type="button"
                      onClick={() => roomContext.addToQueue(t.id)}
                      className="p-1.5 rounded-full bg-[#181B19] hover:bg-[#C5F36A] text-[#F5F6F2] hover:text-[#090A0A] border border-[#282D29] cursor-pointer"
                      title="Add to room queue"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => playSoloTrack(t, recommendations)}
                      className="p-1.5 rounded-full bg-[#181B19] hover:bg-[#C5F36A] text-[#F5F6F2] hover:text-[#090A0A] border border-[#282D29] cursor-pointer"
                      title="Play"
                    >
                      <Play className="w-3.5 h-3.5 fill-current" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </ModalSurface>
  );
}
