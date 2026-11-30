import React from 'react';
import { Play, Pause, Plus, Heart, Radio, ExternalLink } from 'lucide-react';
import { resolveMediaUrl } from '../services/api.js';
import { formatDuration } from '../utils/format.js';
import { useMusic } from '../context/MusicContext.jsx';

export function TrackRow({
  track,
  index,
  onPlay,
  onAddToQueue,
  onStartRoom,
  showAlbum = true,
}) {
  const { currentTrack, isPlaying, isFavourite, toggleFavourite } = useMusic();
  const isCurrent = currentTrack?.id === track.id;
  const isFav = isFavourite(track.id);
  const canPlay = track.playbackAllowed !== false;

  return (
    <div
      className={`group flex items-center gap-3 px-3 py-2.5 rounded-[10px] transition-colors ${
        isCurrent ? 'bg-[#181B19]' : 'hover:bg-[#181B19]/70'
      }`}
    >
      {typeof index === 'number' && (
        <span className="w-5 text-center text-xs text-[#929891] tabular-nums hidden sm:inline">
          {index + 1}
        </span>
      )}

      <div className="relative w-10 h-10 rounded-[6px] overflow-hidden bg-[#111313] shrink-0">
        {track.artworkUrl ? (
          <img
            src={resolveMediaUrl(track.artworkUrl)}
            alt={track.title}
            className="w-full h-full object-cover"
          />
        ) : (
          <div className="w-full h-full bg-[#181B19] flex items-center justify-center text-[10px] text-[#929891]">
            ♪
          </div>
        )}
        {canPlay && (
          <button
            type="button"
            onClick={() => onPlay?.(track)}
            className={`absolute inset-0 bg-black/60 flex items-center justify-center transition-opacity cursor-pointer ${
              isCurrent ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
            }`}
            aria-label={`Play ${track.title}`}
          >
            {isCurrent && isPlaying ? (
              <Pause className="w-4 h-4 text-[#C5F36A] fill-current" />
            ) : (
              <Play className="w-4 h-4 text-[#C5F36A] fill-current ml-0.5" />
            )}
          </button>
        )}
      </div>

      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <p
            className={`text-[13.5px] font-medium truncate ${
              isCurrent ? 'text-[#C5F36A]' : 'text-[#F5F6F2]'
            }`}
          >
            {track.title}
          </p>
          {track.isExperimental && (
            <span className="px-1.5 py-0.5 rounded bg-[#181B19] border border-[#282D29] text-[10px] text-[#929891] shrink-0">
              Experimental
            </span>
          )}
        </div>
        <p className="text-[12px] text-[#929891] truncate">
          {track.artist}
          {track.language && (
            <>
              <span className="mx-1.5 opacity-40">•</span>
              <span>{track.language}</span>
            </>
          )}
        </p>
      </div>

      {showAlbum && (
        <p className="hidden md:block w-40 text-[12.5px] text-[#929891] truncate">
          {track.album}
        </p>
      )}

      <span className="text-[12px] text-[#929891] tabular-nums w-10 text-right hidden sm:inline">
        {track.duration > 0 ? formatDuration(track.duration) : '—'}
      </span>

      <div className="flex items-center gap-1">
        <button
          type="button"
          onClick={() => toggleFavourite(track)}
          className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
            isFav ? 'text-[#C5F36A]' : 'text-[#929891] hover:text-[#F5F6F2]'
          }`}
          title="Favourite"
        >
          <Heart className="w-4 h-4" fill={isFav ? '#C5F36A' : 'none'} />
        </button>
        {!canPlay && track.externalUrl && (
          <a
            href={track.externalUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#181B19] hover:bg-[#C5F36A] text-[#F5F6F2] hover:text-[#090A0A] border border-[#282D29] text-[11px] font-medium transition-colors"
            title="Open Source"
          >
            <span>Open</span>
            <ExternalLink className="w-3 h-3" />
          </a>
        )}
        {canPlay && onAddToQueue && (
          <button
            type="button"
            onClick={() => onAddToQueue(track)}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#111313] hover:bg-[#C5F36A] text-[#F5F6F2] hover:text-[#090A0A] border border-[#282D29] text-[11.5px] font-medium transition-colors cursor-pointer"
            title="Add to room queue"
          >
            <Plus className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Queue</span>
          </button>
        )}
        {canPlay && onStartRoom && (
          <button
            type="button"
            onClick={() => onStartRoom(track)}
            className="p-1.5 rounded-lg text-[#929891] hover:text-[#C5F36A] transition-colors cursor-pointer"
            title="Start room with this track"
          >
            <Radio className="w-4 h-4" />
          </button>
        )}
      </div>
    </div>
  );
}
