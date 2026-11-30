import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Mic2, Loader2, Languages } from 'lucide-react';
import { api } from '../services/api.js';

const TRANSLATE_TARGETS = [
  { code: 'original', label: 'Original' },
  { code: 'en', label: 'English' },
  { code: 'hi', label: 'Hindi' },
  { code: 'pa', label: 'Punjabi' },
  { code: 'es', label: 'Spanish' },
];

export function LyricsPanel({ track, currentTime = 0, maxHeightClass = 'max-h-[260px]' }) {
  const [lyrics, setLyrics] = useState({ found: false, synced: [], plain: '' });
  const [loading, setLoading] = useState(false);
  const [targetLang, setTargetLang] = useState('original');
  const [translatedLines, setTranslatedLines] = useState([]);
  const [translating, setTranslating] = useState(false);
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

  useEffect(() => {
    if (targetLang === 'original' || !lyrics.found) {
      setTranslatedLines([]);
      return;
    }
    const sourceLines =
      lyrics.synced.length > 0
        ? lyrics.synced.map((l) => l.text)
        : lyrics.plain
            .split(/\r?\n/)
            .map((l) => l.trim())
            .filter(Boolean);
    if (!sourceLines.length) return;

    let active = true;
    setTranslating(true);
    api
      .post('/music/lyrics/translate', { lines: sourceLines, target: targetLang })
      .then(({ data }) => {
        if (active) setTranslatedLines(Array.isArray(data?.translated) ? data.translated : []);
      })
      .catch(() => {
        if (active) setTranslatedLines([]);
      })
      .finally(() => {
        if (active) setTranslating(false);
      });
    return () => {
      active = false;
    };
  }, [targetLang, lyrics]);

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

  const headerBar = (
    <div className="flex items-center justify-between gap-2 pb-2 mb-2 border-b border-[#282D29]/60">
      <span className="inline-flex items-center gap-1.5 text-[11px] text-[#929891]">
        <Languages className="w-3.5 h-3.5 text-[#C5F36A]" />
        <span>{translating ? 'Translating...' : 'Translate'}</span>
      </span>
      <select
        value={targetLang}
        onChange={(e) => setTargetLang(e.target.value)}
        className="bg-[#181B19] border border-[#282D29] rounded-full px-2.5 py-0.5 text-[11px] text-[#F5F6F2] focus:outline-none focus:border-[#C5F36A] cursor-pointer"
        aria-label="Lyrics translation language"
      >
        {TRANSLATE_TARGETS.map((opt) => (
          <option key={opt.code} value={opt.code}>
            {opt.label}
          </option>
        ))}
      </select>
    </div>
  );

  if (lyrics.synced.length > 0) {
    return (
      <div>
        {headerBar}
        <div className={`${maxHeightClass} overflow-y-auto space-y-2.5 pr-1`}>
          {lyrics.synced.map((line, i) => {
            const isActive = i === activeIdx;
            const tr = targetLang !== 'original' ? translatedLines[i] : null;
            return (
              <div
                key={`${line.time}-${i}`}
                ref={isActive ? activeLineRef : null}
                className="space-y-0.5"
              >
                <p
                  className={`text-[12.5px] leading-relaxed transition-colors ${
                    isActive
                      ? 'text-[#C5F36A] font-semibold'
                      : i < activeIdx
                        ? 'text-[#929891]/70'
                        : 'text-[#F5F6F2]/85'
                  }`}
                >
                  {line.text}
                </p>
                {tr && tr !== line.text && (
                  <p className={`text-[11px] leading-snug ${isActive ? 'text-[#C5F36A]/85' : 'text-[#929891]'}`}>
                    {tr}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  const plainLines = lyrics.plain
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  return (
    <div>
      {headerBar}
      <div className={`${maxHeightClass} overflow-y-auto space-y-2 pr-1`}>
        {plainLines.map((line, i) => {
          const tr = targetLang !== 'original' ? translatedLines[i] : null;
          return (
            <div key={i} className="space-y-0.5">
              <p className="text-[12px] text-[#F5F6F2]/85 leading-relaxed">{line}</p>
              {tr && tr !== line && (
                <p className="text-[11px] text-[#929891] leading-snug">{tr}</p>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
