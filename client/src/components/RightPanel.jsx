import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Radio, Users, Share2, ArrowUpRight, Disc3, Crown } from 'lucide-react';
import { useMusic } from '../context/MusicContext.jsx';
import { resolveMediaUrl } from '../services/api.js';
import { formatDuration } from '../utils/format.js';
import { ArtworkImage } from './ArtworkImage.jsx';
import { LyricsPanel } from './LyricsPanel.jsx';

export function RightPanel({ onOpenCreateRoom, roomContext }) {
  const { currentTrack, currentTime, duration, isPlaying, soloQueue } = useMusic();
  const [bottomTab, setBottomTab] = useState('queue'); // 'queue' | 'lyrics'

  const track = roomContext?.roomState?.currentTrack || currentTrack;
  const listeners = roomContext?.roomState?.listeners || [];
  const queue = roomContext?.roomState?.queue || soloQueue.slice(0, 4);
  const room = roomContext?.roomState?.room || null;
  const progressPct = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;

  return (
    <aside className="hidden xl:flex flex-col w-[300px] shrink-0 bg-[#111313] border-l border-[#282D29] h-full overflow-y-auto p-4 space-y-5">
      {/* Now Playing Card */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[#929891]">
            Now Playing
          </span>
          {isPlaying && (
            <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#C5F36A]">
              <span className="w-1.5 h-1.5 rounded-full bg-[#C5F36A] animate-pulse" />
              Playing
            </span>
          )}
        </div>

        {track ? (
          <div className="bg-[#181B19] border border-[#282D29] rounded-[14px] p-3.5 space-y-3">
            <div className="aspect-square w-full rounded-[10px] overflow-hidden bg-[#090A0A]">
              <ArtworkImage
                src={track.artworkUrl}
                alt={track.title}
                className="w-full h-full object-cover"
              />
            </div>
            <div className="min-w-0">
              <h3 className="text-[15px] font-semibold text-[#F5F6F2] truncate">{track.title}</h3>
              <p className="text-[13px] text-[#929891] truncate">{track.artist}</p>
            </div>
            <div className="space-y-1.5">
              <div className="h-1 w-full bg-[#282D29] rounded-full overflow-hidden">
                <div
                  className="h-full bg-[#C5F36A] transition-all duration-200"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
              <div className="flex justify-between text-[11px] text-[#929891] tabular-nums">
                <span>{formatDuration(currentTime)}</span>
                <span>{formatDuration(duration)}</span>
              </div>
            </div>
          </div>
        ) : (
          <div className="bg-[#181B19] border border-[#282D29] rounded-[14px] p-6 text-center text-[#929891] text-sm">
            <Disc3 className="w-8 h-8 mx-auto mb-2 opacity-50" />
            Select a track to play
          </div>
        )}
      </section>

      {/* Current Listening Room */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[#929891]">
            Listening Room
          </span>
          {room && (
            <Link
              to={`/room/${room.roomId}`}
              className="text-[11px] font-medium text-[#C5F36A] hover:underline inline-flex items-center gap-0.5"
            >
              Open <ArrowUpRight className="w-3 h-3" />
            </Link>
          )}
        </div>

        {room ? (
          <div className="bg-[#181B19] border border-[#282D29] rounded-[14px] p-3.5 space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="text-[14px] font-semibold text-[#F5F6F2] truncate">{room.name}</p>
                <p className="text-[11px] text-[#83D98A] font-medium mt-0.5">
                  SYNCED • {listeners.filter((l) => l.isConnected).length} LISTENING
                </p>
              </div>
              <button
                type="button"
                onClick={() => navigator.clipboard?.writeText(`${window.location.origin}/room/${room.roomId}`)}
                className="p-1.5 rounded-lg bg-[#111313] border border-[#282D29] text-[#929891] hover:text-[#C5F36A] transition-colors"
                title="Copy invite link"
              >
                <Share2 className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="space-y-1.5 pt-1 border-t border-[#282D29]/70">
              <p className="text-[11px] text-[#929891] font-medium">Friends Listening</p>
              <div className="flex flex-wrap gap-1.5">
                {listeners.map((l) => (
                  <span
                    key={l.userId}
                    className="inline-flex items-center gap-1.5 px-2 py-1 rounded-full bg-[#111313] border border-[#282D29] text-[11.5px] text-[#F5F6F2]"
                  >
                    <span
                      className={`w-1.5 h-1.5 rounded-full ${
                        l.isConnected ? 'bg-[#83D98A]' : 'bg-[#929891]/40'
                      }`}
                    />
                    <span className="truncate max-w-[90px]">{l.displayName}</span>
                    {l.userId === room.hostId && <Crown className="w-3 h-3 text-[#C5F36A]" />}
                  </span>
                ))}
              </div>
            </div>
          </div>
        ) : (
          <div className="bg-[#181B19] border border-[#282D29] rounded-[14px] p-4 space-y-3">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-[#C5F36A]/12 text-[#C5F36A] flex items-center justify-center">
                <Radio className="w-4 h-4" />
              </div>
              <div>
                <p className="text-[13px] font-semibold text-[#F5F6F2]">Listen with friends</p>
                <p className="text-[11.5px] text-[#929891]">Real-time synced rooms</p>
              </div>
            </div>
            <button
              type="button"
              onClick={onOpenCreateRoom}
              className="w-full py-2 rounded-[10px] bg-[#C5F36A] hover:bg-[#A9D94F] text-[#090A0A] text-[12.5px] font-semibold transition-colors cursor-pointer"
            >
              Start a Listening Room
            </button>
          </div>
        )}
      </section>

      {/* Shared Queue / Live Lyrics Tabs */}
      <section className="space-y-2.5">
        <div className="flex items-center justify-between border-b border-[#282D29] pb-2">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setBottomTab('queue')}
              className={`px-2.5 py-1 rounded-full text-[11px] font-semibold uppercase tracking-wider transition-colors cursor-pointer ${
                bottomTab === 'queue'
                  ? 'bg-[#181B19] text-[#C5F36A]'
                  : 'text-[#929891] hover:text-[#F5F6F2]'
              }`}
            >
              Up Next ({queue.length})
            </button>
            <button
              type="button"
              onClick={() => setBottomTab('lyrics')}
              className={`px-2.5 py-1 rounded-full text-[11px] font-semibold uppercase tracking-wider transition-colors cursor-pointer ${
                bottomTab === 'lyrics'
                  ? 'bg-[#181B19] text-[#C5F36A]'
                  : 'text-[#929891] hover:text-[#F5F6F2]'
              }`}
            >
              Lyrics
            </button>
          </div>
        </div>

        {bottomTab === 'lyrics' ? (
          <LyricsPanel track={track} currentTime={currentTime} maxHeightClass="max-h-[260px]" />
        ) : queue.length > 0 ? (
          <div className="space-y-1.5">
            {queue.slice(0, 4).map((item, i) => {
              const t = item.track || item;
              return (
                <div
                  key={item.itemId || t.id || i}
                  className="flex items-center gap-2.5 p-2 rounded-[10px] bg-[#181B19]/60 border border-[#282D29]/50"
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
                </div>
              );
            })}
          </div>
        ) : (
          <div className="flex items-center gap-2 text-[12px] text-[#929891] py-2">
            <Users className="w-4 h-4 opacity-60" />
            <span>Queue is empty. Add songs to play next.</span>
          </div>
        )}
      </section>
    </aside>
  );
}
