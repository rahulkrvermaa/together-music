import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Play, Radio, Sparkles, ArrowRight, RefreshCw, AlertTriangle } from 'lucide-react';
import { useMusic } from '../context/MusicContext.jsx';
import { api, resolveMediaUrl } from '../services/api.js';
import { MusicCard } from '../components/MusicCard.jsx';
import { TrackRow } from '../components/TrackRow.jsx';
import { ArtworkImage } from '../components/ArtworkImage.jsx';

export function HomePage({ onStartRoomWithTrack }) {
  const {
    tracks,
    artists,
    recommendations,
    recentlyPlayed,
    playSoloTrack,
    loadingCatalog,
    catalogNotice,
    retryCatalog,
  } = useMusic();

  const [hindiTracks, setHindiTracks] = useState([]);
  const [punjabiTracks, setPunjabiTracks] = useState([]);

  useEffect(() => {
    let active = true;
    Promise.allSettled([
      api.get('/music/search', { params: { q: 'Hindi Bollywood' } }),
      api.get('/music/search', { params: { q: 'Punjabi' } }),
    ]).then(([hRes, pRes]) => {
      if (!active) return;
      if (hRes.status === 'fulfilled') {
        setHindiTracks((hRes.value.data.tracks || []).slice(0, 10));
      }
      if (pRes.status === 'fulfilled') {
        setPunjabiTracks((pRes.value.data.tracks || []).slice(0, 10));
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const featured = tracks[0] || null;

  if (loadingCatalog) {
    return (
      <div role="status" aria-label="Loading music" className="p-6 space-y-6 animate-pulse">
        <div className="h-56 rounded-[16px] bg-[#111313]" />
        <div className="h-44 rounded-[12px] bg-[#111313]" />
      </div>
    );
  }

  return (
    <div className="p-4 sm:p-6 space-y-8 pb-12">
      {catalogNotice && (
        <div className="flex items-center justify-between gap-3 px-4 py-2.5 rounded-[12px] bg-[#181B19] border border-[#282D29] text-xs text-[#929891]">
          <span className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-[#C5F36A] shrink-0" />
            <span>{catalogNotice}</span>
          </span>
          <button
            type="button"
            onClick={retryCatalog}
            className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#111313] hover:bg-[#222623] text-[#F5F6F2] font-medium shrink-0 cursor-pointer"
          >
            <RefreshCw className="w-3 h-3" />
            <span>Retry</span>
          </button>
        </div>
      )}

      {/* Editorial Featured Section */}
      {featured && (
        <section className="relative overflow-hidden rounded-[16px] bg-[#111313] border border-[#282D29] p-5 sm:p-7">
          <div className="flex flex-col md:flex-row md:items-center gap-6">
            <div className="w-36 h-36 sm:w-44 sm:h-44 rounded-[12px] overflow-hidden bg-[#090A0A] shrink-0 border border-[#282D29]">
              <ArtworkImage
                src={featured.artworkUrl}
                alt={featured.title}
                className="w-full h-full object-cover"
              />
            </div>

            <div className="flex-1 min-w-0 space-y-3">
              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#181B19] border border-[#282D29] text-[11px] font-medium text-[#C5F36A]">
                <Sparkles className="w-3 h-3" />
                <span>Trending Now • Live Stream</span>
              </div>
              <h2 className="text-2xl sm:text-3xl font-bold text-[#F5F6F2] tracking-tight leading-tight">
                {featured.title}
              </h2>
              <p className="text-sm text-[#929891]">
                {featured.artist} <span className="mx-1.5 opacity-40">•</span> {featured.genre}
              </p>

              <div className="flex flex-wrap items-center gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => playSoloTrack(featured, tracks)}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#C5F36A] hover:bg-[#A9D94F] text-[#090A0A] text-[13px] font-semibold transition-colors cursor-pointer"
                >
                  <Play className="w-4 h-4 fill-current" />
                  <span>Play Now</span>
                </button>
                <button
                  type="button"
                  onClick={() => onStartRoomWithTrack(featured)}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-[#181B19] hover:bg-[#222623] border border-[#282D29] text-[#F5F6F2] text-[13px] font-medium transition-colors cursor-pointer"
                >
                  <Radio className="w-4 h-4 text-[#C5F36A]" />
                  <span>Start Listening Room</span>
                </button>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Real-Time Recommended For You */}
      {recommendations.length > 0 && (
        <section className="space-y-3.5">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-[17px] font-semibold text-[#F5F6F2] tracking-tight">
                Recommended for You
              </h2>
              <p className="text-[11.5px] text-[#929891]">
                Updates dynamically based on what you listen to
              </p>
            </div>
            <Link
              to="/explore"
              className="text-xs font-medium text-[#929891] hover:text-[#C5F36A] inline-flex items-center gap-1"
            >
              Explore <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
          <div className="flex gap-3.5 overflow-x-auto pb-2 no-scrollbar">
            {recommendations.slice(0, 10).map((track) => (
              <MusicCard
                key={track.id}
                track={track}
                onPlay={(t) => playSoloTrack(t, recommendations)}
              />
            ))}
          </div>
        </section>
      )}

      {/* Recently Played */}
      {recentlyPlayed.length > 0 && (
        <section className="space-y-3.5">
          <div className="flex items-center justify-between">
            <h2 className="text-[17px] font-semibold text-[#F5F6F2] tracking-tight">
              Recently Played
            </h2>
            <Link
              to="/library?tab=recent"
              className="text-xs font-medium text-[#929891] hover:text-[#C5F36A] inline-flex items-center gap-1"
            >
              See all <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
          <div className="flex gap-3.5 overflow-x-auto pb-2 no-scrollbar">
            {recentlyPlayed.slice(0, 8).map((track) => (
              <MusicCard
                key={track.id}
                track={track}
                onPlay={(t) => playSoloTrack(t, recentlyPlayed)}
              />
            ))}
          </div>
        </section>
      )}

      {/* Popular Artists (Live) */}
      {artists.length > 0 && (
        <section className="space-y-3.5">
          <div className="flex items-center justify-between">
            <h2 className="text-[17px] font-semibold text-[#F5F6F2] tracking-tight">
              Popular Artists
            </h2>
            <Link
              to="/explore"
              className="text-xs font-medium text-[#929891] hover:text-[#C5F36A] inline-flex items-center gap-1"
            >
              View all <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
          <div className="flex gap-4 overflow-x-auto pb-2 no-scrollbar">
            {artists.slice(0, 10).map((artist) => (
              <Link
                key={artist.id}
                to={`/search?q=${encodeURIComponent(artist.name)}`}
                className="group w-[112px] shrink-0 text-center space-y-2"
              >
                <div className="w-[104px] h-[104px] mx-auto rounded-full overflow-hidden border border-[#282D29] group-hover:border-[#C5F36A] transition-colors bg-[#111313]">
                  <ArtworkImage
                    src={artist.artworkUrl}
                    alt={artist.name}
                    variant="artist"
                    className="w-full h-full object-cover"
                  />
                </div>
                <p className="text-[13px] font-medium text-[#F5F6F2] truncate">{artist.name}</p>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* Hindi & Bollywood Live Shelf */}
      {hindiTracks.length > 0 && (
        <section className="space-y-3.5">
          <div className="flex items-center justify-between">
            <h2 className="text-[17px] font-semibold text-[#F5F6F2] tracking-tight">
              Hindi & Bollywood
            </h2>
            <Link
              to="/search?language=Hindi"
              className="text-xs font-medium text-[#929891] hover:text-[#C5F36A]"
            >
              View all
            </Link>
          </div>
          <div className="flex gap-3.5 overflow-x-auto pb-2 no-scrollbar">
            {hindiTracks.map((track) => (
              <MusicCard
                key={track.id}
                track={track}
                onPlay={(t) => playSoloTrack(t, hindiTracks)}
              />
            ))}
          </div>
        </section>
      )}

      {/* Punjabi Vibes Live Shelf */}
      {punjabiTracks.length > 0 && (
        <section className="space-y-3.5">
          <div className="flex items-center justify-between">
            <h2 className="text-[17px] font-semibold text-[#F5F6F2] tracking-tight">
              Punjabi Vibes
            </h2>
            <Link
              to="/search?language=Punjabi"
              className="text-xs font-medium text-[#929891] hover:text-[#C5F36A]"
            >
              View all
            </Link>
          </div>
          <div className="flex gap-3.5 overflow-x-auto pb-2 no-scrollbar">
            {punjabiTracks.map((track) => (
              <MusicCard
                key={track.id}
                track={track}
                onPlay={(t) => playSoloTrack(t, punjabiTracks)}
              />
            ))}
          </div>
        </section>
      )}

      {/* Trending Compact Track List */}
      <section className="space-y-3.5">
        <div className="flex items-center justify-between">
          <h2 className="text-[17px] font-semibold text-[#F5F6F2] tracking-tight">
            Trending Tracks
          </h2>
          <Link to="/search" className="text-xs font-medium text-[#929891] hover:text-[#C5F36A]">
            Browse all
          </Link>
        </div>
        <div className="bg-[#111313] border border-[#282D29] rounded-[14px] p-2 divide-y divide-[#282D29]/40">
          {tracks.length > 0 ? (
            tracks.slice(0, 10).map((track, idx) => (
              <TrackRow
                key={track.id}
                track={track}
                index={idx}
                onPlay={(t) => playSoloTrack(t, tracks)}
                onStartRoom={onStartRoomWithTrack}
              />
            ))
          ) : (
            <div className="py-10 px-4 text-center space-y-3">
              <p className="text-sm text-[#929891]">
                No tracks loaded yet. Make sure the backend server is running.
              </p>
              <button
                type="button"
                onClick={retryCatalog}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[#C5F36A] hover:bg-[#A9D94F] text-[#090A0A] text-xs font-semibold cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Reload Catalog</span>
              </button>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
