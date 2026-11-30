import React, { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Heart, Clock, ListMusic, Plus, Play } from 'lucide-react';
import { useMusic } from '../context/MusicContext.jsx';
import { TrackRow } from '../components/TrackRow.jsx';

export function LibraryPage({ onStartRoomWithTrack }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const tab = searchParams.get('tab') || 'favourites';
  const {
    favourites,
    recentlyPlayed,
    playlists,
    createPlaylist,
    playSoloTrack,
  } = useMusic();

  const [newPlaylistName, setNewPlaylistName] = useState('');

  const favTracks = favourites.filter((t) => typeof t === 'object' && t?.id);

  const tabs = [
    { id: 'favourites', label: 'Favourite Songs', icon: Heart },
    { id: 'recent', label: 'Recently Played', icon: Clock },
    { id: 'playlists', label: 'Your Playlists', icon: ListMusic },
  ];

  const list = tab === 'recent' ? recentlyPlayed : favTracks;

  const handleCreatePlaylist = (e) => {
    e.preventDefault();
    if (!newPlaylistName.trim()) return;
    createPlaylist(newPlaylistName.trim());
    setNewPlaylistName('');
  };

  return (
    <div className="p-4 sm:p-6 space-y-6 pb-12">
      <div className="space-y-1">
        <h1 className="text-xl font-bold text-[#F5F6F2] tracking-tight">My Library</h1>
        <p className="text-xs text-[#929891]">Your saved favourites, listening history, and playlists</p>
      </div>

      <div className="flex flex-wrap gap-2">
        {tabs.map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setSearchParams({ tab: item.id })}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-medium border transition-colors cursor-pointer ${
                active
                  ? 'bg-[#C5F36A] text-[#090A0A] border-[#C5F36A]'
                  : 'bg-[#111313] text-[#929891] border-[#282D29] hover:text-[#F5F6F2]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      {tab === 'playlists' ? (
        <div className="space-y-5">
          <form onSubmit={handleCreatePlaylist} className="flex gap-2 max-w-md">
            <input
              type="text"
              value={newPlaylistName}
              onChange={(e) => setNewPlaylistName(e.target.value)}
              placeholder="New playlist name..."
              className="flex-1 bg-[#111313] border border-[#282D29] focus:border-[#C5F36A] rounded-[10px] px-3.5 py-2 text-xs text-[#F5F6F2] placeholder-[#929891] focus:outline-none"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-[10px] bg-[#C5F36A] hover:bg-[#A9D94F] text-[#090A0A] text-xs font-semibold cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Create
            </button>
          </form>

          {playlists.length === 0 ? (
            <div className="bg-[#111313] border border-[#282D29] rounded-[14px] p-8 text-center text-xs text-[#929891]">
              No playlists yet. Create one above to organize your favourite tracks.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {playlists.map((pl) => (
                <div
                  key={pl.id}
                  className="p-5 rounded-[14px] bg-[#111313] border border-[#282D29] flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-base font-semibold text-[#F5F6F2] truncate">{pl.name}</p>
                    <p className="text-xs text-[#929891]">{pl.tracks.length} tracks</p>
                  </div>
                  {pl.tracks.length > 0 && (
                    <button
                      type="button"
                      onClick={() => playSoloTrack(pl.tracks[0], pl.tracks)}
                      className="w-9 h-9 rounded-full bg-[#C5F36A] text-[#090A0A] flex items-center justify-center shrink-0 cursor-pointer"
                      aria-label={`Play ${pl.name}`}
                    >
                      <Play className="w-4 h-4 fill-current ml-0.5" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="bg-[#111313] border border-[#282D29] rounded-[14px] p-2">
          {list.length === 0 ? (
            <p className="text-xs text-[#929891] p-6 text-center">
              {tab === 'favourites'
                ? 'Tap the heart icon on any track to save it here.'
                : 'Play a song to see your listening history.'}
            </p>
          ) : (
            <div className="divide-y divide-[#282D29]/40">
              {list.map((track, idx) => (
                <TrackRow
                  key={track.id}
                  track={track}
                  index={idx}
                  onPlay={(t) => playSoloTrack(t, list)}
                  onStartRoom={onStartRoomWithTrack}
                />
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
