const FALLBACK_TRACKS = [
  {
    id: 'fallback-1',
    provider: 'fallback',
    providerTrackId: 'fallback-1',
    title: 'Midnight Mumbai',
    artist: 'Aarav & The Echoes',
    album: 'City Lights',
    duration: 45,
    language: 'Hindi',
    genre: 'Bollywood',
    baseFreq: 220,
    chord: [220, 277.18, 329.63, 440],
    color: '#C5F36A',
  },
  {
    id: 'fallback-2',
    provider: 'fallback',
    providerTrackId: 'fallback-2',
    title: 'Highway Chandigarh',
    artist: 'Dilraj',
    album: 'Punjab Express',
    duration: 45,
    language: 'Punjabi',
    genre: 'Pop',
    baseFreq: 246.94,
    chord: [246.94, 311.13, 369.99, 493.88],
    color: '#60A5FA',
  },
  {
    id: 'fallback-3',
    provider: 'fallback',
    providerTrackId: 'fallback-3',
    title: 'Monsoon Acoustic',
    artist: 'Kavya Nair',
    album: 'Unplugged Sessions',
    duration: 45,
    language: 'Hindi',
    genre: 'Romantic',
    baseFreq: 196,
    chord: [196, 246.94, 293.66, 392],
    color: '#F472B6',
  },
  {
    id: 'fallback-4',
    provider: 'fallback',
    providerTrackId: 'fallback-4',
    title: 'Neon Horizon',
    artist: 'Synthwave Collective',
    album: 'After Hours',
    duration: 45,
    language: 'English',
    genre: 'Electronic',
    baseFreq: 261.63,
    chord: [261.63, 329.63, 392, 523.25],
    color: '#34D399',
  },
  {
    id: 'fallback-5',
    provider: 'fallback',
    providerTrackId: 'fallback-5',
    title: 'Banaras Dawn',
    artist: 'Pandit Raghav',
    album: 'Morning Ragas',
    duration: 45,
    language: 'Hindi',
    genre: 'Classical',
    baseFreq: 174.61,
    chord: [174.61, 220, 261.63, 349.23],
    color: '#FBBF24',
  },
  {
    id: 'fallback-6',
    provider: 'fallback',
    providerTrackId: 'fallback-6',
    title: 'Amritsar Nights',
    artist: 'Gurpreet Gill',
    album: 'Desi Groove',
    duration: 45,
    language: 'Punjabi',
    genre: 'Folk',
    baseFreq: 293.66,
    chord: [293.66, 369.99, 440, 587.33],
    color: '#A78BFA',
  },
  {
    id: 'fallback-7',
    provider: 'fallback',
    providerTrackId: 'fallback-7',
    title: 'Marina Breeze',
    artist: 'Ananya Sundar',
    album: 'Coastal Lo-Fi',
    duration: 45,
    language: 'Tamil',
    genre: 'Pop',
    baseFreq: 233.08,
    chord: [233.08, 293.66, 349.23, 466.16],
    color: '#38BDF8',
  },
  {
    id: 'fallback-8',
    provider: 'fallback',
    providerTrackId: 'fallback-8',
    title: 'Golden Hour Lo-Fi',
    artist: 'TOGETHER Studio',
    album: 'Ambient Radio',
    duration: 45,
    language: 'English',
    genre: 'Electronic',
    baseFreq: 207.65,
    chord: [207.65, 261.63, 311.13, 415.3],
    color: '#FB7185',
  },
];

function makeArtworkSvg(title, artist, accent) {
  const safeTitle = String(title).replace(/[<>&"]/g, '');
  const safeArtist = String(artist).replace(/[<>&"]/g, '');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="480" height="480" viewBox="0 0 480 480">
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#181B19"/>
      <stop offset="100%" stop-color="#090A0A"/>
    </linearGradient>
  </defs>
  <rect width="480" height="480" fill="url(#g)"/>
  <circle cx="240" cy="200" r="110" fill="${accent}" fill-opacity="0.16" stroke="${accent}" stroke-opacity="0.6" stroke-width="3"/>
  <circle cx="240" cy="200" r="34" fill="${accent}" fill-opacity="0.85"/>
  <text x="240" y="365" text-anchor="middle" fill="#F5F6F2" font-family="system-ui, sans-serif" font-size="26" font-weight="700">${safeTitle}</text>
  <text x="240" y="402" text-anchor="middle" fill="#929891" font-family="system-ui, sans-serif" font-size="18">${safeArtist}</text>
</svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

function toPublicTrack(t) {
  return {
    id: t.id,
    provider: 'fallback',
    providerTrackId: t.providerTrackId,
    title: t.title,
    artist: t.artist,
    album: t.album,
    artworkUrl: makeArtworkSvg(t.title, t.artist, t.color),
    streamUrl: `/api/music/fallback-stream/${encodeURIComponent(t.id)}`,
    externalUrl: '',
    duration: t.duration,
    language: t.language,
    genre: t.genre,
    license: 'Built-in Fallback Stream',
    playbackAllowed: true,
  };
}

export function getFallbackTracks(query = '', filters = {}) {
  const q = (query || '').trim().toLowerCase();
  const lang = (filters.language || '').trim().toLowerCase();
  const genre = (filters.genre || '').trim().toLowerCase();

  const matches = FALLBACK_TRACKS.filter((t) => {
    if (lang && lang !== 'all' && t.language.toLowerCase() !== lang) return false;
    if (genre && genre !== 'all' && t.genre.toLowerCase() !== genre) return false;
    if (!q) return true;
    const haystack = `${t.title} ${t.artist} ${t.album} ${t.language} ${t.genre}`.toLowerCase();
    return q.split(/\s+/).some((term) => haystack.includes(term));
  });

  const list = matches.length > 0 ? matches : FALLBACK_TRACKS;
  return list.map(toPublicTrack);
}

export function getFallbackTrackById(trackId) {
  const found = FALLBACK_TRACKS.find((t) => t.id === trackId || t.providerTrackId === trackId);
  return found ? toPublicTrack(found) : null;
}

export function getFallbackAlbums(query = '') {
  const q = (query || '').trim().toLowerCase();
  const albums = FALLBACK_TRACKS.map((t) => ({
    id: `fallback-pl-${t.id}`,
    title: t.album,
    artist: t.artist,
    artworkUrl: makeArtworkSvg(t.album, t.artist, t.color),
    externalUrl: '',
    provider: 'fallback',
  }));
  if (!q) return albums;
  const filtered = albums.filter(
    (a) => a.title.toLowerCase().includes(q) || a.artist.toLowerCase().includes(q)
  );
  return filtered.length > 0 ? filtered : albums;
}

export function getFallbackArtists(query = '') {
  const q = (query || '').trim().toLowerCase();
  const artists = FALLBACK_TRACKS.map((t) => ({
    id: `fallback-usr-${t.id}`,
    name: t.artist,
    artworkUrl: makeArtworkSvg(t.artist, t.genre, t.color),
    externalUrl: '',
    provider: 'fallback',
  }));
  if (!q) return artists;
  const filtered = artists.filter((a) => a.name.toLowerCase().includes(q));
  return filtered.length > 0 ? filtered : artists;
}

const wavCache = new Map();

export function getFallbackWavBuffer(trackId) {
  const spec = FALLBACK_TRACKS.find((t) => t.id === trackId) || FALLBACK_TRACKS[0];
  if (wavCache.has(spec.id)) return wavCache.get(spec.id);

  const sampleRate = 22050;
  const numChannels = 1;
  const bitsPerSample = 16;
  const numSamples = sampleRate * spec.duration;
  const dataSize = numSamples * numChannels * (bitsPerSample / 8);
  const buffer = Buffer.alloc(44 + dataSize);

  // RIFF/WAV header
  buffer.write('RIFF', 0);
  buffer.writeUInt32LE(36 + dataSize, 4);
  buffer.write('WAVE', 8);
  buffer.write('fmt ', 12);
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20);
  buffer.writeUInt16LE(numChannels, 22);
  buffer.writeUInt32LE(sampleRate, 24);
  buffer.writeUInt32LE(sampleRate * numChannels * (bitsPerSample / 8), 28);
  buffer.writeUInt16LE(numChannels * (bitsPerSample / 8), 32);
  buffer.writeUInt16LE(bitsPerSample, 34);
  buffer.write('data', 36);
  buffer.writeUInt32LE(dataSize, 40);

  const chord = spec.chord;
  for (let i = 0; i < numSamples; i++) {
    const t = i / sampleRate;
    const step = Math.floor(t * 2) % chord.length;
    const noteFreq = chord[step];
    const padFreq = spec.baseFreq * 0.5;
    const beatPos = (t * 2) % 1;
    const env = Math.exp(-3.5 * beatPos) * 0.6 + 0.4;
    const sample =
      0.22 * env * Math.sin(2 * Math.PI * noteFreq * t) +
      0.12 * Math.sin(2 * Math.PI * padFreq * t);
    const clamped = Math.max(-1, Math.min(1, sample));
    buffer.writeInt16LE(Math.round(clamped * 32767), 44 + i * 2);
  }

  wavCache.set(spec.id, buffer);
  return buffer;
}
