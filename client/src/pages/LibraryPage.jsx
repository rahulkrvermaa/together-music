import React, { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Heart, Clock, ListMusic, Plus, Play, Sparkles, WifiOff, Download, Trash2, Loader2, ArrowLeft } from 'lucide-react';
import { useMusic } from '../context/MusicContext.jsx';
import { api } from '../services/api.js';
import { TrackRow } from '../components/TrackRow.jsx';

const PROMPT_CHIPS = [
  'Chill Hindi evening',
  '90s Punjabi workout',
  'Romantic Bollywood rain',
  'Late night lo-fi',
];

export function LibraryPage({ onStartRoomWithTrack }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const tab = searchParams.get('tab') || 'favourites';
  const {
    favourites,
    recentlyPlayed,
    playlists,
    createPlaylist,
    deletePlaylist,
    removeTrackFromPlaylist,
    playSoloTrack,
    isOnline,
    offlineTracks,
    deleteOfflineTrack,
    downloadOfflinePack,
  } = useMusic();

  const [newPlaylistName, setNewPlaylistName] = useState('');
  const [selectedPlaylistId, setSelectedPlaylistId] = useState(null);
  const [aiPrompt, setAiPrompt] = useState('');
  const [generating, setGenerating] = useState(false);
  const [genError, setGenError] = useState('');
  const [cachingOffline, setCachingOffline] = useState(false);

  const favTracks = favourites.filter((t) => typeof t === 'object' && t?.id);
  const selectedPlaylist = playlists.find((pl) => pl.id === selectedPlaylistId) || null;

  const tabs = [
    { id: 'favourites', label: 'Favourite Songs', icon: Heart },
    { id: 'recent', label: 'Recently Played', icon: Clock },
    { id: 'playlists', label: 'Your Playlists', icon: ListMusic },
    { id: 'offline', label: `Offline (${offlineTracks.length})`, icon: WifiOff },
  ];

  const list = tab === 'recent' ? recentlyPlayed : favTracks;

  const handleCreatePlaylist = (e) => {
    e.preventDefault();
    if (!newPlaylistName.trim()) return;
    createPlaylist(newPlaylistName.trim());
    setNewPlaylistName('');
  };

  const handleGeneratePlaylist = async (promptValue) => {
    const clean = (promptValue ?? aiPrompt).trim();
    if (!clean || generating) return;
    setGenerating(true);
    setGenError('');
    try {
      const { data } = await api.post('/music/playlist-generate', { prompt: clean });
      if (Array.isArray(data?.tracks) && data.tracks.length > 0) {
        createPlaylist(data.name || clean, data.tracks);
        setAiPrompt('');
      } else {
        setGenError('No matching tracks found for that prompt. Try another mood.');
      }
    } catch {
      setGenError('Could not generate playlist right now.');
    } finally {
      setGenerating(false);
    }
  };

  const handleDownloadPack = async () => {
    setCachingOffline(true);
    try {
      await downloadOfflinePack();
    } finally {
      setCachingOffline(false);
    }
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

      {tab === 'offline' ? (
        <div className="space-y-4">
          <div className="bg-[#111313] border border-[#282D29] rounded-[14px] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <span
                  className={`w-2 h-2 rounded-full ${isOnline ? 'bg-[#83D98A]' : 'bg-[#F26B6B]'}`}
                />
                <h3 className="text-sm font-semibold text-[#F5F6F2]">
                  {isOnline ? 'Online — Ready to Cache' : 'Offline Mode Active'}
                </h3>
              </div>
              <p className="text-xs text-[#929891]">
                Cache the built-in 8-track WAV pack in your browser so you can play music without internet.
              </p>
            </div>
            <button
              type="button"
              onClick={handleDownloadPack}
              disabled={cachingOffline || !isOnline}
              className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-full bg-[#C5F36A] hover:bg-[#A9D94F] disabled:opacity-50 text-[#090A0A] text-xs font-semibold cursor-pointer shrink-0"
            >
              {cachingOffline ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Download className="w-3.5 h-3.5" />
              )}
              <span>{cachingOffline ? 'Caching...' : 'Download Offline Pack'}</span>
            </button>
          </div>

          <div className="bg-[#111313] border border-[#282D29] rounded-[14px] p-2">
            {offlineTracks.length === 0 ? (
              <p className="text-xs text-[#929891] p-6 text-center">
                No tracks cached offline yet. Click &ldquo;Download Offline Pack&rdquo; above.
              </p>
            ) : (
              <div className="divide-y divide-[#282D29]/40">
                {offlineTracks.map((track, idx) => (
                  <div key={track.id} className="flex items-center gap-2 pr-2">
                    <div className="flex-1 min-w-0">
                      <TrackRow
                        track={track}
                        index={idx}
                        onPlay={(t) => playSoloTrack(t, offlineTracks)}
                        onStartRoom={onStartRoomWithTrack}
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => deleteOfflineTrack(track.id)}
                      className="p-2 rounded-lg text-[#929891] hover:text-[#F26B6B] cursor-pointer shrink-0"
                      title="Remove from offline cache"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      ) : tab === 'playlists' ? (
        <div className="space-y-5">
          {/* Prompt-based Smart Playlist Generator */}
          <div className="bg-[#111313] border border-[#282D29] rounded-[14px] p-4 sm:p-5 space-y-3">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#C5F36A]" />
              <h3 className="text-sm font-semibold text-[#F5F6F2]">
                Smart Playlist Generator
              </h3>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleGeneratePlaylist();
              }}
              className="flex flex-col sm:flex-row gap-2"
            >
              <input
                type="text"
                value={aiPrompt}
                onChange={(e) => setAiPrompt(e.target.value)}
                aria-label="Playlist description"
                placeholder='Describe a vibe, e.g. "chill Hindi evening" or "90s Punjabi workout"...'
                className="flex-1 bg-[#181B19] border border-[#282D29] focus:border-[#C5F36A] rounded-[10px] px-3.5 py-2 text-xs text-[#F5F6F2] placeholder-[#929891] focus:outline-none"
              />
              <button
                type="submit"
                disabled={generating || !aiPrompt.trim()}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-[10px] bg-[#C5F36A] hover:bg-[#A9D94F] disabled:opacity-50 text-[#090A0A] text-xs font-semibold cursor-pointer shrink-0"
              >
                {generating ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Sparkles className="w-3.5 h-3.5" />
                )}
                <span>{generating ? 'Generating...' : 'Generate'}</span>
              </button>
            </form>
            <div className="flex flex-wrap gap-1.5">
              {PROMPT_CHIPS.map((chip) => (
                <button
                  key={chip}
                  type="button"
                  disabled={generating}
                  onClick={() => {
                    setAiPrompt(chip);
                    handleGeneratePlaylist(chip);
                  }}
                  className="px-2.5 py-1 rounded-full bg-[#181B19] hover:bg-[#222623] border border-[#282D29] text-[11px] text-[#929891] hover:text-[#C5F36A] transition-colors cursor-pointer"
                >
                  {chip}
                </button>
              ))}
            </div>
            {genError && <p className="text-xs text-[#F26B6B]">{genError}</p>}
          </div>

          <form onSubmit={handleCreatePlaylist} className="flex gap-2 max-w-md">
            <input
              type="text"
              value={newPlaylistName}
              onChange={(e) => setNewPlaylistName(e.target.value)}
              aria-label="New playlist name"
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

          {selectedPlaylist ? (
            <div className="space-y-4">
              <div className="bg-[#111313] border border-[#282D29] rounded-[14px] p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <button
                    type="button"
                    onClick={() => setSelectedPlaylistId(null)}
                    className="p-2 rounded-full bg-[#181B19] hover:bg-[#222623] border border-[#282D29] text-[#F5F6F2] cursor-pointer shrink-0"
                    title="Back to playlists"
                  >
                    <ArrowLeft className="w-4 h-4" />
                  </button>
                  <div className="min-w-0">
                    <h3 className="text-base sm:text-lg font-bold text-[#F5F6F2] truncate">
                      {selectedPlaylist.name}
                    </h3>
                    <p className="text-xs text-[#929891]">
                      {selectedPlaylist.tracks.length} {selectedPlaylist.tracks.length === 1 ? 'song' : 'songs'}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {selectedPlaylist.tracks.length > 0 && (
                    <button
                      type="button"
                      onClick={() => playSoloTrack(selectedPlaylist.tracks[0], selectedPlaylist.tracks)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#C5F36A] hover:bg-[#A9D94F] text-[#090A0A] text-xs font-semibold cursor-pointer"
                    >
                      <Play className="w-3.5 h-3.5 fill-current" />
                      <span>Play All</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      deletePlaylist(selectedPlaylist.id);
                      setSelectedPlaylistId(null);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-full bg-[#181B19] hover:bg-[#2A1818] border border-[#282D29] text-xs font-medium text-[#F26B6B] cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Delete</span>
                  </button>
                </div>
              </div>

              <div className="bg-[#111313] border border-[#282D29] rounded-[14px] p-2">
                {selectedPlaylist.tracks.length === 0 ? (
                  <p className="text-xs text-[#929891] p-6 text-center">
                    This playlist has no songs yet.
                  </p>
                ) : (
                  <div className="divide-y divide-[#282D29]/40">
                    {selectedPlaylist.tracks.map((track, idx) => (
                      <div key={track.id} className="flex items-center gap-2 pr-2">
                        <div className="flex-1 min-w-0">
                          <TrackRow
                            track={track}
                            index={idx}
                            onPlay={(t) => playSoloTrack(t, selectedPlaylist.tracks)}
                            onStartRoom={onStartRoomWithTrack}
                          />
                        </div>
                        <button
                          type="button"
                          onClick={() => removeTrackFromPlaylist(selectedPlaylist.id, track.id)}
                          className="p-2 rounded-lg text-[#929891] hover:text-[#F26B6B] cursor-pointer shrink-0"
                          title="Remove from playlist"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ) : playlists.length === 0 ? (
            <div className="bg-[#111313] border border-[#282D29] rounded-[14px] p-8 text-center text-xs text-[#929891]">
              No playlists yet. Create one above to organize your favourite tracks.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {playlists.map((pl) => (
                <div
                  key={pl.id}
                  onClick={() => setSelectedPlaylistId(pl.id)}
                  className="p-5 rounded-[14px] bg-[#111313] hover:bg-[#181B19] border border-[#282D29] flex items-center justify-between gap-3 transition-colors cursor-pointer"
                >
                  <div className="min-w-0">
                    <p className="text-base font-semibold text-[#F5F6F2] truncate">{pl.name}</p>
                    <p className="text-xs text-[#929891]">{pl.tracks.length} tracks</p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {pl.tracks.length > 0 && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          playSoloTrack(pl.tracks[0], pl.tracks);
                        }}
                        className="w-9 h-9 rounded-full bg-[#C5F36A] text-[#090A0A] flex items-center justify-center cursor-pointer"
                        aria-label={`Play ${pl.name}`}
                      >
                        <Play className="w-4 h-4 fill-current ml-0.5" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        deletePlaylist(pl.id);
                      }}
                      className="p-2 rounded-full bg-[#181B19] hover:bg-[#2A1818] text-[#929891] hover:text-[#F26B6B] border border-[#282D29] cursor-pointer"
                      aria-label={`Delete ${pl.name}`}
                      title="Delete playlist"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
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
