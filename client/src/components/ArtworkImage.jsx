import React, { useState } from 'react';
import { Music2, User } from 'lucide-react';
import { resolveMediaUrl } from '../services/api.js';

export function ArtworkImage({
  src,
  alt = '',
  className = '',
  variant = 'track',
}) {
  const [failed, setFailed] = useState(false);
  const resolved = resolveMediaUrl(src);

  if (!resolved || failed) {
    const Icon = variant === 'artist' ? User : Music2;
    return (
      <div
        className={`flex items-center justify-center bg-[#181B19] text-[#929891] ${className}`}
        aria-label={alt}
      >
        <Icon className="w-1/3 h-1/3 opacity-60" />
      </div>
    );
  }

  return (
    <img
      src={resolved}
      alt={alt}
      loading="lazy"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}
