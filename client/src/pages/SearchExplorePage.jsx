import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Search, AlertTriangle, ExternalLink } from 'lucide-react';
import { api, resolveMediaUrl } from '../services/api.js';
import { useMusic } from '../context/MusicContext.jsx';
import { TrackRow } from '../components/TrackRow.jsx';

const LANGUAGES = ['All', 'Hindi', 'Bhojpuri', 'Punjabi', 'Tamil', 'Telugu', 'Bengali', 'Marathi', 'English'];
const GENRES = ['All', 'Bollywood', 'Pop', 'Classical', 'Folk', 'Devotional', 'Romantic', 'Electronic'];

export function SearchExplorePage({ onStartRoomWithTrack }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const { playSoloTrack } = useMusic();

  const [query, setQuery] = useState(searchParams.get('q') || '');
  const [language, setLanguage] = useState(searchParams.get('language') || 'All');
  const [genre, setGenre] = useState(searchParams.get('genre') || 'All');
  const [searchType, setSearchType] = useState('song'); // 'song' | 'album' | 'artist'
  const [results, setResults] = useState([]);
  const [errorMessage, setErrorMessage] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const urlQ = searchParams.get('q') || '';
    const urlLang = searchParams.get('language') || 'All';
    setQuery(urlQ);
    setLanguage(urlLang);
  }, [searchParams]);

  useEffect(() => {
    let active = true;
    async function runSearch() {
      setLoading(true);
      setErrorMessage('');
      try {
        if (searchType === 'album') {
          const { data } = await api.get('/music/albums', { params: { q: query } });
          if (!active) return;
          setResults(data.albums || []);
          if (data.error) setErrorMessage(data.message || 'Album search failed.');
        } else if (searchType === 'artist') {
          const { data } = await api.get('/music/artists', { params: { q: query } });
          if (!active) return;
          setResults(data.artists || []);
          if (data.error) setErrorMessage(data.message || 'Artist search failed.');
        } else {
          const { data } = await api.get('/music/search', {
            params: {
              q: query,
              language: language === 'All' ? '' : language,
              genre: genre === 'All' ? '' : genre,
            },
          });
          if (!active) return;
          setResults(data.tracks || []);
          if (data.error) setErrorMessage(data.message || 'Search failed.');
        }
      } catch {
        if (active) {
          setResults([]);
          setErrorMessage('Search request failed or timed out. Please try again.');
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    const t = setTimeout(runSearch, 200);
    return () => {
      active = false;
      clearTimeout(t);
    };
  }, [query, language, genre, searchType]);

  return (
    <div className="p-4 sm:p-6 space-y-6 pb-12">
      <div>
        <h1 className="text-xl font-bold text-[#F5F6F2] tracking-tight">Explore & Search</h1>
        <p className="text-xs text-[#929891] mt-0.5">
          Real-time discovery across songs, playlists, and artists
        </p>
      </div>

      {/* Search Input & Type Tabs */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-[#929891] absolute left-4 top-1/2 -translate-y-1/2" />
          <input
            type="text" aria-label="Search catalog"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setSearchParams((prev) => {
                const next = new URLSearchParams(prev);
                if (e.target.value) next.set('q', e.target.value);
                else next.delete('q');
                return next;
              });
            }}
            placeholder="Search songs, artists, genres, or languages..."
            className="w-full bg-[#111313] border border-[#282D29] focus:border-[#C5F36A] rounded-[12px] pl-11 pr-4 py-3 text-sm text-[#F5F6F2] placeholder-[#929891] focus:outline-none"
          />
        </div>

        <div className="inline-flex p-1 rounded-[12px] bg-[#111313] border border-[#282D29] self-start">
          {[
            { id: 'song', label: 'Songs' },
            { id: 'album', label: 'Playlists' },
            { id: 'artist', label: 'Artists' },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setSearchType(t.id)}
              className={`px-3.5 py-2 rounded-[9px] text-xs font-medium transition-colors cursor-pointer ${
                searchType === t.id ? 'bg-[#181B19] text-[#C5F36A]' : 'text-[#929891] hover:text-[#F5F6F2]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* Language & Genre Filters */}
      {searchType === 'song' && (
        <div className="space-y-3">
          <div className="space-y-1.5">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#929891]">
              Language
            </p>
            <div className="flex flex-wrap gap-2">
              {LANGUAGES.map((lang) => (
                <button
                  key={lang}
                  type="button"
                  onClick={() => setLanguage(lang)}
                  className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-colors cursor-pointer ${
                    language === lang
                      ? 'bg-[#C5F36A] text-[#090A0A] border-[#C5F36A]'
                      : 'bg-[#111313] text-[#929891] border-[#282D29] hover:text-[#F5F6F2]'
                  }`}
                >
                  {lang}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#929891]">
              Genre
            </p>
            <div className="flex flex-wrap gap-2">
              {GENRES.map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => setGenre(g)}
                  className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-colors cursor-pointer ${
                    genre === g
                      ? 'bg-[#C5F36A]/15 text-[#C5F36A] border-[#C5F36A]/50'
                      : 'bg-[#111313] text-[#929891] border-[#282D29] hover:text-[#F5F6F2]'
                  }`}
                >
                  {g}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {errorMessage && (
        <div className="p-4 rounded-[12px] bg-[#181B19] border border-[#282D29] flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-[#F26B6B] shrink-0 mt-0.5" />
          <p className="text-xs text-[#929891]">{errorMessage}</p>
        </div>
      )}

      {/* Results */}
      {loading ? (
        <div className="bg-[#111313] border border-[#282D29] rounded-[14px] p-8 text-center text-xs text-[#929891]">
          Searching live catalogue...
        </div>
      ) : results.length === 0 ? (
        <div className="bg-[#111313] border border-[#282D29] rounded-[14px] p-8 text-center text-xs text-[#929891]">
          No matching {searchType}s found. Try another query or filter.
        </div>
      ) : searchType === 'album' ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
          {results.map((alb) => (
            <div
              key={alb.id}
              className="bg-[#111313] border border-[#282D29] rounded-[12px] p-3 space-y-2.5"
            >
              <img
                src={resolveMediaUrl(alb.artworkUrl)}
                alt={alb.title}
                className="aspect-square w-full rounded-[8px] object-cover bg-[#090A0A]"
              />
              <div className="min-w-0">
                <p className="text-sm font-semibold text-[#F5F6F2] truncate">{alb.title}</p>
                <p className="text-xs text-[#929891] truncate">{alb.artist}</p>
              </div>
              {alb.externalUrl && (
                <a
                  href={alb.externalUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-[#C5F36A] hover:underline"
                >
                  View on Audius <ExternalLink className="w-3 h-3" />
                </a>
              )}
            </div>
          ))}
        </div>
      ) : searchType === 'artist' ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
          {results.map((art) => (
            <button
              key={art.id}
              type="button"
              onClick={() => {
                setSearchType('song');
                setQuery(art.name);
              }}
              className="bg-[#111313] hover:bg-[#181B19] border border-[#282D29] rounded-[12px] p-4 text-center space-y-2.5 transition-colors cursor-pointer"
            >
              <img
                src={resolveMediaUrl(art.artworkUrl)}
                alt={art.name}
                className="w-20 h-20 mx-auto rounded-full object-cover bg-[#090A0A] border border-[#282D29]"
              />
              <p className="text-sm font-semibold text-[#F5F6F2] truncate">{art.name}</p>
              <p className="text-[11px] text-[#C5F36A]">View Tracks</p>
            </button>
          ))}
        </div>
      ) : (
        <div className="bg-[#111313] border border-[#282D29] rounded-[14px] p-2 divide-y divide-[#282D29]/40">
          {results.map((track, idx) => (
            <TrackRow
              key={track.id}
              track={track}
              index={idx}
              onPlay={(t) => playSoloTrack(t, results)}
              onStartRoom={onStartRoomWithTrack}
            />
          ))}
        </div>
      )}
    </div>
  );
}
