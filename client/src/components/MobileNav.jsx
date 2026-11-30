import React from 'react';
import { NavLink } from 'react-router-dom';
import { Home, Search, Library, Radio } from 'lucide-react';

const MOBILE_ITEMS = [
  { to: '/', label: 'Home', icon: Home },
  { to: '/search', label: 'Search', icon: Search },
  { to: '/library', label: 'Library', icon: Library },
  { to: '/rooms', label: 'Rooms', icon: Radio },
];

export function MobileNav() {
  return (
    <nav className="lg:hidden fixed bottom-0 left-0 right-0 z-30 h-[60px] bg-[#090A0A] border-t border-[#282D29] flex items-center justify-around px-2">
      {MOBILE_ITEMS.map((item) => {
        const Icon = item.icon;
        return (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.to === '/'}
            className={({ isActive }) =>
              `flex flex-col items-center justify-center gap-1 px-3 py-1 rounded-lg text-[11px] font-medium transition-colors ${
                isActive ? 'text-[#C5F36A]' : 'text-[#929891]'
              }`
            }
          >
            <Icon className="w-5 h-5" />
            <span>{item.label}</span>
          </NavLink>
        );
      })}
    </nav>
  );
}
