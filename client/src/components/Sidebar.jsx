import React from 'react';
import { NavLink } from 'react-router-dom';
import {
  Home,
  Compass,
  Search,
  Library,
  Radio,
  Clock,
  ListMusic,
  Heart,
  Settings,
  Wifi,
} from 'lucide-react';
import { TogetherLogo } from './TogetherLogo.jsx';
import { useMusic } from '../context/MusicContext.jsx';

const NAV_MAIN = [
  { to: '/', label: 'Home', icon: Home },
  { to: '/explore', label: 'Explore', icon: Compass },
  { to: '/search', label: 'Search', icon: Search },
  { to: '/library', label: 'My Library', icon: Library },
  { to: '/rooms', label: 'Listening Rooms', icon: Radio },
];

const NAV_LIBRARY = [
  { to: '/library?tab=recent', label: 'Recently Played', icon: Clock },
  { to: '/library?tab=playlists', label: 'Your Playlists', icon: ListMusic },
  { to: '/library?tab=favourites', label: 'Favourite Songs', icon: Heart },
];

export function Sidebar({ onOpenSettings }) {
  const { user, activeRoomId } = useMusic();

  return (
    <aside className="hidden lg:flex flex-col w-[230px] shrink-0 bg-[#111313] border-r border-[#282D29] h-full select-none">
      <div className="px-5 pt-6 pb-5">
        <NavLink to="/" className="inline-block focus:outline-none">
          <TogetherLogo />
        </NavLink>
      </div>

      <nav className="flex-1 px-3 space-y-6 overflow-y-auto">
        <div className="space-y-1">
          {NAV_MAIN.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                className={({ isActive }) =>
                  `flex items-center gap-3 px-3 py-2.5 rounded-[10px] text-[13.5px] font-medium transition-colors ${
                    isActive
                      ? 'bg-[#C5F36A]/12 text-[#C5F36A]'
                      : 'text-[#929891] hover:text-[#F5F6F2] hover:bg-[#181B19]'
                  }`
                }
              >
                <Icon className="w-[18px] h-[18px] shrink-0" />
                <span className="truncate">{item.label}</span>
                {item.to === '/rooms' && activeRoomId && (
                  <span className="ml-auto w-2 h-2 rounded-full bg-[#C5F36A]" title="In a room" />
                )}
              </NavLink>
            );
          })}
        </div>

        <div>
          <p className="px-3 mb-2 text-[11px] font-semibold uppercase tracking-wider text-[#929891]/70">
            Collection
          </p>
          <div className="space-y-1">
            {NAV_LIBRARY.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  className="flex items-center gap-3 px-3 py-2 rounded-[10px] text-[13.5px] font-medium text-[#929891] hover:text-[#F5F6F2] hover:bg-[#181B19] transition-colors"
                >
                  <Icon className="w-[17px] h-[17px] shrink-0" />
                  <span className="truncate">{item.label}</span>
                </NavLink>
              );
            })}
          </div>
        </div>
      </nav>

      <div className="p-3 border-t border-[#282D29] space-y-2">
        <div className="flex items-center justify-between px-2.5 py-2 rounded-[10px] bg-[#181B19]">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-7 h-7 rounded-full bg-[#C5F36A]/18 text-[#C5F36A] flex items-center justify-center text-xs font-bold shrink-0">
              {user?.avatar || 'L'}
            </div>
            <div className="min-w-0">
              <p className="text-[13px] font-medium text-[#F5F6F2] truncate">
                {user?.displayName || 'Listener'}
              </p>
              <div className="flex items-center gap-1.5 text-[11px] text-[#83D98A]">
                <Wifi className="w-3 h-3" />
                <span>Connected</span>
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onOpenSettings}
            className="p-1.5 rounded-lg text-[#929891] hover:text-[#F5F6F2] hover:bg-[#282D29]/60 transition-colors"
            title="Settings"
          >
            <Settings className="w-4 h-4" />
          </button>
        </div>
      </div>
    </aside>
  );
}
