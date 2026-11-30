import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Mic2, Loader2 } from 'lucide-react';
import { api } from '../services/api.js';

export function LyricsPanel({ track, currentTime = 0, maxHeightClass = 'max-h-[260px]' }) {
  const [lyrics, setLyrics] = useState({ found: false, synced: [], plain: '' });
  const [loading, setLoading] = useState(false);
  const activeLineRef = useRef(null);

  useEffect(() => {
    if (!track?.title) {
      setLyrics({ found: false, synced: [], plain: '' });
      return;
    }
    let active = true;
    setLoading(true);
    api
      .get('/music/lyrics', {
        params: { title: track.title, artist: track.artist || '' },
      })
      .then(({ data }) => {
        if (active) {
          setLyrics({
            found: Boolean(data?.found),
            synced: Array.isArray(data?.synced) ? data.synced : [],
            plain: data?.plain || '',
          });
        }
      })
      .catch(() => {
        if (active) setLyrics({ found: false, synced: [], plain: '' });
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [track?.id, track?.title, track?.artist]);

  const activeIdx = useMemo(() => {
    if (!lyrics.synced.length) return -1;
    let idx = -1;
    for (let i = 0; i < lyrics.synced.length; i++) {
      if (lyrics.synced[i].time <= currentTime + 0.3) {
        idx = i;
      } else {
        break;
      }
    }
    return idx;
  }, [lyrics.synced, currentTime]);

  useEffect(() => {
    activeLineRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, [activeIdx]);

  if (!track) {
    return (
      <div className="py-6 text-center text-xs text-[#929891]">
        Play a song to view live lyrics.
      </div>
    );
  }

  if (loading) {
    return (
      <div className="py-6 flex items-center justify-center gap-2 text-xs text-[#929891]">
        <Loader2 className="w-4 h-4 animate-spin text-[#C5F36A]" />
        <span>Fetching lyrics...</span>
      </div>
    );
  }

  if (!lyrics.found) {
    return (
      <div className="py-6 text-center space-y-1.5">
        <Mic2 className="w-5 h-5 text-[#929891]/60 mx-auto" />
        <p className="text-xs text-[#929891]">No synced lyrics found for this track.</p>
      </div>
    );
  }

  if (lyrics.synced.length > 0) {
    return (
      <div className={`${maxHeightClass} overflow-y-auto space-y-2 pr-1`}>
        {lyrics.synced.map((line, i) => {
          const isActive = i === activeIdx;
          return (
            <p
              key={`${line.time}-${i}`}
              ref={isActive ? activeLineRef : null}
              className={`text-[12.5px] leading-relaxed transition-colors ${
                isActive
                  ? 'text-[#C5F36A] font-semibold'
                  : i < activeIdx
                    ? 'text-[#929891]/70'
                    : 'text-[#F5F6F2]/80'
              }`}
            >
              {line.text}
            </p>
          );
        })}
      </div>
    );
  }

  return (
    <div className={`${maxHeightClass} overflow-y-auto pr-1`}>
      <p className="text-[12px] text-[#F5F6F2]/85 whitespace-pre-line leading-relaxed">
        {lyrics.plain}
      </p>
    </div>
  );
}
