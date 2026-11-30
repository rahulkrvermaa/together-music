import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Radio, Users, Plus, LogIn, ArrowRight } from 'lucide-react';
import { api } from '../services/api.js';
import { getSocket } from '../services/socket.js';
import { useMusic } from '../context/MusicContext.jsx';

export function RoomsDirectoryPage({ onOpenCreateRoom, onOpenJoinRoom }) {
  const { user } = useMusic();
  const [rooms, setRooms] = useState([]);
  const [loading, setLoading] = useState(true);

  const [error, setError] = useState(false);
  const fetchRooms = useCallback(() => {
    api
      .get('/rooms')
      .then(({ data }) => { setRooms(data.rooms || []); setError(false); })
      .catch(() => setError(true))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    fetchRooms();
    const token = localStorage.getItem('together_token');
    if (!token) return;
    const socket = getSocket(token);
    if (!socket.connected) socket.connect();
    socket.on('rooms-updated', fetchRooms);
    return () => {
      socket.off('rooms-updated', fetchRooms);
    };
  }, [fetchRooms, user]);

  return (
    <div className="p-4 sm:p-6 space-y-6 pb-12">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-[#F5F6F2] tracking-tight">Listening Rooms</h1>
          <p className="text-xs text-[#929891] mt-0.5">
            Live directory — updates in real time as rooms open and close
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onOpenJoinRoom}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#181B19] border border-[#282D29] text-xs font-medium text-[#F5F6F2] cursor-pointer"
          >
            <LogIn className="w-3.5 h-3.5" /> Join by ID
          </button>
          <button
            type="button"
            onClick={onOpenCreateRoom}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#C5F36A] text-[#090A0A] text-xs font-semibold cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" /> Create Room
          </button>
        </div>
      </div>

      {loading ? (
        <div role="status" aria-label="Loading active rooms" className="grid md:grid-cols-2 gap-4 animate-pulse">
          {[0, 1].map((key) => <div key={key} className="h-20 rounded-[14px] bg-[#181B19]" />)}
        </div>
      ) : error ? (
        <p role="alert" className="text-sm">Could not load rooms. <button className="underline" onClick={fetchRooms}>Retry</button></p>
      ) : rooms.length === 0 ? (
        <div className="bg-[#111313] border border-[#282D29] rounded-[16px] p-10 text-center space-y-3">
          <Radio className="w-8 h-8 text-[#C5F36A] mx-auto" />
          <h2 className="text-base font-semibold text-[#F5F6F2]">No active public rooms</h2>
          <p className="text-xs text-[#929891] max-w-sm mx-auto">
            Create a listening room and share the invite link with your friends to listen together in real time.
          </p>
          <button
            type="button"
            onClick={onOpenCreateRoom}
            className="px-5 py-2.5 rounded-full bg-[#C5F36A] text-[#090A0A] text-xs font-semibold cursor-pointer"
          >
            Create Listening Room
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {rooms.map((r) => (
            <Link
              key={r.roomId}
              to={`/room/${r.roomId}`}
              className="group bg-[#111313] hover:bg-[#181B19] border border-[#282D29] rounded-[14px] p-4 flex items-center justify-between gap-4 transition-colors"
            >
              <div className="min-w-0 space-y-1">
                <div className="flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-[#83D98A] animate-pulse" />
                  <span className="text-[11px] font-mono text-[#929891]">{r.roomId}</span>
                </div>
                <h3 className="text-base font-semibold text-[#F5F6F2] truncate">{r.name}</h3>
                <div className="flex items-center gap-1.5 text-xs text-[#929891]">
                  <Users className="w-3.5 h-3.5" />
                  <span>{r.listenerCount || 0} listening</span>
                </div>
              </div>
              <span className="p-2 rounded-full bg-[#181B19] group-hover:bg-[#C5F36A] text-[#929891] group-hover:text-[#090A0A] transition-colors">
                <ArrowRight className="w-4 h-4" />
              </span>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
