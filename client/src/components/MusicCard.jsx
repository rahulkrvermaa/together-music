import React from 'react';
import { Play, Pause } from 'lucide-react';
import { useMusic } from '../context/MusicContext.jsx';
import { ArtworkImage } from './ArtworkImage.jsx';

export function MusicCard({ track, onPlay }) {
  const { currentTrack, isPlaying } = useMusic();
  const isCurrent = currentTrack?.id === track.id;

  return (
    <div
      onClick={() => onPlay?.(track)}
      className="group w-[164px] sm:w-[178px] shrink-0 bg-[#111313] hover:bg-[#181B19] border border-[#282D29]/70 rounded-[12px] p-3 transition-colors cursor-pointer"
    >
      <div className="relative aspect-square w-full rounded-[8px] overflow-hidden bg-[#090A0A] mb-3">
        <ArtworkImage
          src={track.artworkUrl}
          alt={track.title}
          className="w-full h-full object-cover"
        />
        <button
          type="button"
          aria-label={`Play ${track.title}`}
          className={`absolute bottom-2 right-2 w-9 h-9 rounded-full bg-[#C5F36A] text-[#090A0A] flex items-center justify-center shadow-lg transition-all cursor-pointer ${
            isCurrent ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-1 group-hover:opacity-100 group-hover:translate-y-0'
          }`}
        >
          {isCurrent && isPlaying ? (
            <Pause className="w-4 h-4 fill-current" />
          ) : (
            <Play className="w-4 h-4 fill-current ml-0.5" />
          )}
        </button>
      </div>
      <p className={`text-[13.5px] font-semibold truncate ${isCurrent ? 'text-[#C5F36A]' : 'text-[#F5F6F2]'}`}>
        {track.title}
      </p>
      <p className="text-[12px] text-[#929891] truncate mt-0.5">{track.artist}</p>
    </div>
  );
}
