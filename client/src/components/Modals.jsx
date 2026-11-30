import { ModalSurface } from './ModalSurface.jsx';
import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { X, Radio, LogIn, CheckCircle2, AlertTriangle } from 'lucide-react';
import { api } from '../services/api.js';
import { useMusic } from '../context/MusicContext.jsx';

export function CreateRoomModal({ open, onClose, initialTrack = null }) {
  const { user, updateDisplayName } = useMusic();
  const [roomName, setRoomName] = useState('');
  const [displayName, setDisplayName] = useState(user?.displayName || '');
  const [isPrivate, setIsPrivate] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const navigate = useNavigate();

  if (!open) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setError('');
    try {
      if (displayName.trim() && displayName.trim() !== user?.displayName) {
        await updateDisplayName(displayName.trim());
      }
      const { data } = await api.post('/rooms', {
        name: roomName.trim() || `${displayName.trim() || user?.displayName || 'My'}'s Lounge`,
        isPrivate,
        initialTrackId: initialTrack?.id || null,
      });
      onClose();
      navigate(`/room/${data.room.roomId}`);
    } catch (err) {
      setError(err.response?.data?.error || 'Could not create listening room.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ModalSurface label="Create listening room" onClose={onClose} className="m-auto w-[calc(100%-2rem)] max-w-md max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-[16px] bg-[#111313] text-inherit backdrop:bg-black/75 backdrop:backdrop-blur-sm">
      <div className="w-full max-w-md bg-[#111313] border border-[#282D29] rounded-[16px] p-6 space-y-5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#C5F36A]/15 text-[#C5F36A] flex items-center justify-center">
              <Radio className="w-4 h-4" />
            </div>
            <h2 className="text-lg font-bold text-[#F5F6F2]">Create Listening Room</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="p-1.5 rounded-lg text-[#929891] hover:text-[#F5F6F2]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="create-name" className="block text-xs font-medium text-[#929891] mb-1.5">
              Room Name
            </label>
            <input id="create-name"
              type="text"
              value={roomName}
              onChange={(e) => setRoomName(e.target.value)}
              placeholder="e.g. Midnight Bollywood Drive"
              className="w-full bg-[#181B19] border border-[#282D29] focus:border-[#C5F36A] rounded-[10px] px-3.5 py-2.5 text-sm text-[#F5F6F2] placeholder-[#929891]/60 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="create-display-name" className="block text-xs font-medium text-[#929891] mb-1.5">
              Your Display Name
            </label>
            <input id="create-display-name"
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder={user?.displayName || 'Listener'}
              className="w-full bg-[#181B19] border border-[#282D29] focus:border-[#C5F36A] rounded-[10px] px-3.5 py-2.5 text-sm text-[#F5F6F2] placeholder-[#929891]/60 focus:outline-none"
            />
          </div>

          <label className="flex items-center gap-2.5 text-xs text-[#929891] cursor-pointer">
            <input
              type="checkbox"
              checked={isPrivate}
              onChange={(e) => setIsPrivate(e.target.checked)}
              className="accent-[#C5F36A] rounded"
            />
            <span>Private room (invite link only)</span>
          </label>

          {error && <p className="text-xs text-[#F26B6B]">{error}</p>}

          <div className="flex justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-full bg-[#181B19] text-[#F5F6F2] text-xs font-medium border border-[#282D29] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2 rounded-full bg-[#C5F36A] hover:bg-[#A9D94F] text-[#090A0A] text-xs font-semibold cursor-pointer disabled:opacity-50"
            >
              {submitting ? 'Creating...' : 'Create Room'}
            </button>
          </div>
        </form>
      </div>
    </ModalSurface>
  );
}

export function JoinRoomModal({ open, onClose }) {
  const { user, updateDisplayName } = useMusic();
  const [roomId, setRoomId] = useState('');
  const [displayName, setDisplayName] = useState(user?.displayName || '');
  const [error, setError] = useState('');
  const [checking, setChecking] = useState(false);
  const navigate = useNavigate();

  if (!open) return null;

  const handleJoin = async (e) => {
    e.preventDefault();
    const cleaned = roomId.trim().split('/').pop();
    if (!cleaned) {
      setError('Please enter a room ID or invitation link.');
      return;
    }
    setChecking(true);
    setError('');
    try {
      await api.get(`/rooms/${cleaned}`);
      if (displayName.trim() && displayName.trim() !== user?.displayName) {
        await updateDisplayName(displayName.trim());
      }
      onClose();
      navigate(`/room/${cleaned}`);
    } catch (err) {
      setError(err.response?.data?.error || 'Room not found or no longer active.');
    } finally {
      setChecking(false);
    }
  };

  return (
    <ModalSurface label="Join listening room" onClose={onClose} className="m-auto w-[calc(100%-2rem)] max-w-md max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-[16px] bg-[#111313] text-inherit backdrop:bg-black/75 backdrop:backdrop-blur-sm">
      <div className="w-full max-w-md bg-[#111313] border border-[#282D29] rounded-[16px] p-6 space-y-5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#181B19] border border-[#282D29] text-[#C5F36A] flex items-center justify-center">
              <LogIn className="w-4 h-4" />
            </div>
            <h2 className="text-lg font-bold text-[#F5F6F2]">Join Listening Room</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="p-1.5 rounded-lg text-[#929891] hover:text-[#F5F6F2]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleJoin} className="space-y-4">
          <div>
            <label htmlFor="join-id" className="block text-xs font-medium text-[#929891] mb-1.5">
              Room ID or Invite URL
            </label>
            <input id="join-id"
              type="text"
              value={roomId}
              onChange={(e) => setRoomId(e.target.value)}
              placeholder="e.g. TG4K9M2P"
              className="w-full bg-[#181B19] border border-[#282D29] focus:border-[#C5F36A] rounded-[10px] px-3.5 py-2.5 text-sm text-[#F5F6F2] placeholder-[#929891]/60 focus:outline-none uppercase"
            />
          </div>

          <div>
            <label htmlFor="join-display-name" className="block text-xs font-medium text-[#929891] mb-1.5">
              Display Name
            </label>
            <input id="join-display-name"
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder={user?.displayName || 'Listener'}
              className="w-full bg-[#181B19] border border-[#282D29] focus:border-[#C5F36A] rounded-[10px] px-3.5 py-2.5 text-sm text-[#F5F6F2] placeholder-[#929891]/60 focus:outline-none"
            />
          </div>

          {error && <p className="text-xs text-[#F26B6B]">{error}</p>}

          <div className="flex justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-full bg-[#181B19] text-[#F5F6F2] text-xs font-medium border border-[#282D29] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={checking}
              className="px-5 py-2 rounded-full bg-[#C5F36A] hover:bg-[#A9D94F] text-[#090A0A] text-xs font-semibold cursor-pointer disabled:opacity-50"
            >
              {checking ? 'Checking...' : 'Join Room'}
            </button>
          </div>
        </form>
      </div>
    </ModalSurface>
  );
}

export function SettingsModal({ open, onClose }) {
  const { user, updateDisplayName, providers } = useMusic();
  const [name, setName] = useState(user?.displayName || '');
  const [saved, setSaved] = useState(false);

  if (!open) return null;

  const handleSave = async (e) => {
    e.preventDefault();
    if (!name.trim()) return;
    await updateDisplayName(name.trim());
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  };

  return (
    <ModalSurface label="Settings and providers" onClose={onClose} className="m-auto w-[calc(100%-2rem)] max-w-md max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-[16px] bg-[#111313] text-inherit backdrop:bg-black/75 backdrop:backdrop-blur-sm">
      <div className="w-full max-w-md bg-[#111313] border border-[#282D29] rounded-[16px] p-6 space-y-5">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-[#F5F6F2]">Settings & Providers</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="p-1.5 rounded-lg text-[#929891] hover:text-[#F5F6F2]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSave} className="space-y-3">
          <label htmlFor="settings-display-name" className="block text-xs font-medium text-[#929891]">Display Name</label>
          <div className="flex gap-2">
            <input id="settings-display-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="flex-1 bg-[#181B19] border border-[#282D29] focus:border-[#C5F36A] rounded-[10px] px-3 py-2 text-sm text-[#F5F6F2] focus:outline-none"
            />
            <button
              type="submit"
              className="px-4 py-2 rounded-[10px] bg-[#C5F36A] text-[#090A0A] text-xs font-semibold cursor-pointer"
            >
              {saved ? 'Saved' : 'Save'}
            </button>
          </div>
        </form>

        <div className="space-y-2.5 pt-2 border-t border-[#282D29]">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#929891]">
            Music Providers
          </p>
          {providers.map((p) => (
            <div
              key={p.provider}
              className="p-3 rounded-[10px] bg-[#181B19] border border-[#282D29] space-y-1"
            >
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold text-[#F5F6F2] capitalize">
                  {p.provider} Provider
                </span>
                {p.available ? (
                  <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#83D98A]">
                    <CheckCircle2 className="w-3.5 h-3.5" /> Active
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#929891]">
                    <AlertTriangle className="w-3.5 h-3.5 text-[#F4A261]" /> Unavailable
                  </span>
                )}
              </div>
              <p className="text-xs text-[#929891] leading-relaxed">{p.reason}</p>
            </div>
          ))}
        </div>
      </div>
    </ModalSurface>
  );
}
