import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, Plus, LogIn, Radio, Settings } from 'lucide-react';
import { getGreeting } from '../utils/format.js';
import { TogetherLogo } from './TogetherLogo.jsx';

export function TopBar({ onOpenCreateRoom, onOpenJoinRoom, onOpenSettings }) {
  const [query, setQuery] = useState('');
  const navigate = useNavigate();

  const handleSubmit = (e) => {
    e.preventDefault();
    navigate(`/search?q=${encodeURIComponent(query.trim())}`);
  };

  return (
    <header className="sticky top-0 z-20 bg-[#090A0A]/90 backdrop-blur-md border-b border-[#282D29]/70 px-4 sm:px-6 py-3.5">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="lg:hidden">
            <TogetherLogo compact />
          </div>
          <div className="hidden sm:block">
            <h1 className="text-[17px] font-semibold text-[#F5F6F2] tracking-tight truncate">
              {getGreeting()}
            </h1>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 min-w-0 max-w-md">
          <div className="relative">
            <Search className="w-4 h-4 text-[#929891] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text" aria-label="Search music"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search songs, artists, albums, languages..."
              className="w-full bg-[#111313] border border-[#282D29] focus:border-[#C5F36A]/70 rounded-full pl-10 pr-4 py-2 text-[13px] text-[#F5F6F2] placeholder-[#929891] focus:outline-none transition-colors"
            />
          </div>
        </form>

        <div className="flex items-center gap-1.5 shrink-0">
          <button type="button" aria-label="Settings" onClick={onOpenSettings} className="lg:hidden p-2 text-[#929891]">
            <Settings className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onOpenJoinRoom}
            className="inline-flex items-center gap-1.5 px-3 sm:px-3.5 py-2 rounded-full bg-[#181B19] hover:bg-[#222623] border border-[#282D29] text-[13px] font-medium text-[#F5F6F2] transition-colors cursor-pointer"
            title="Join Room"
          >
            <LogIn className="w-3.5 h-3.5 text-[#929891]" />
            <span className="hidden sm:inline">Join Room</span>
          </button>
          <button
            type="button"
            onClick={onOpenCreateRoom} aria-label="Create room"
            className="inline-flex items-center gap-1.5 px-3.5 sm:px-4 py-2 rounded-full bg-[#C5F36A] hover:bg-[#A9D94F] text-[#090A0A] text-[13px] font-semibold transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4 stroke-[2.5]" />
            <span className="hidden sm:inline">Create Room</span>
            <Radio className="w-3.5 h-3.5 sm:hidden" />
          </button>
        </div>
      </div>
    </header>
  );
}
