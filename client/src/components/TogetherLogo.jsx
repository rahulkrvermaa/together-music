import React from 'react';

export function TogetherLogo({ compact = false }) {
  return (
    <div className="flex items-center gap-2.5 select-none">
      <svg
        width="28"
        height="28"
        viewBox="0 0 28 28"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
      >
        <circle cx="11" cy="14" r="7.5" stroke="#C5F36A" strokeWidth="2.2" />
        <circle cx="17" cy="14" r="7.5" stroke="#F5F6F2" strokeWidth="1.8" strokeOpacity="0.85" />
        <circle cx="14" cy="14" r="2.2" fill="#C5F36A" />
      </svg>
      {!compact && (
        <span className="text-[16px] font-extrabold tracking-[0.12em] text-[#F5F6F2]">
          TOGETHER
        </span>
      )}
    </div>
  );
}
