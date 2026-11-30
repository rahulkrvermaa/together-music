# TOGETHER — Real-Time Synchronized Music Listening

**TOGETHER** is a personal, non-commercial synchronized music listening web application where friends can discover tracks, create listening rooms, and listen together in real time.

## Features

- **Real-Time Synchronized Listening Rooms**: Authoritative server playback state (`status`, `trackId`, `position`, `startedAt`, `revision`) with NTP-style clock-offset estimation (`sync:ping`), future start timestamps, late-joiner catch-up, and periodic drift correction.
- **Host & Listener Permissions**: Server-verified guest session tokens (HMAC-SHA256). Hosts control play, pause, seek, skip, queue reordering, and track removal; listeners can search, add songs to the shared queue, and view live listeners.
- **Modular Music Provider Architecture**:
  - `YouTubeProvider`: Official YouTube Data API v3 + YouTube IFrame Player integration (`YOUTUBE_API_KEY`) for latest Hindi, Punjabi, Bhojpuri, and global tracks.
  - `AudiusProvider`: Official Audius Public Music API provider (`https://api.audius.co/v1`, no API key required) with automatic fallback to a built-in offline WAV catalog when external APIs are unavailable.
- **Responsive Dark UI**: Dedicated 3-column desktop layout (230px sidebar, flexible main stage, 300px right panel, fixed bottom player) and dedicated mobile experience (bottom navigation, mini-player, expandable full-screen Now Playing view).

## Folder Structure

```
.
├── client/
│   ├── src/
│   │   ├── components/
│   │   ├── context/
│   │   ├── hooks/
│   │   ├── pages/
│   │   ├── services/
│   │   ├── styles/
│   │   ├── utils/
│   │   ├── App.jsx
│   │   └── main.jsx
│   ├── .env.example
│   ├── index.html
│   ├── package.json
│   └── vite.config.js
├── server/
│   ├── config/
│   ├── controllers/
│   ├── middleware/
│   ├── models/
│   ├── providers/
│   ├── routes/
│   ├── services/
│   ├── sockets/
│   ├── tests/
│   ├── utils/
│   ├── .env.example
│   ├── package.json
│   └── server.js
├── .gitignore
├── package.json
└── README.md
```

## Environment Variables

### Backend (`server/.env`)
```env
PORT=5000
NODE_ENV=development
MONGODB_URI=
CLIENT_ORIGIN=http://localhost:5173
SESSION_SECRET=replace-with-long-random-secret
AUDIUS_APP_NAME=TOGETHER
YOUTUBE_API_KEY=
```
*(If `MONGODB_URI` is left blank in local development, the server automatically falls back to an in-memory store.)*

### Frontend (`client/.env`)
```env
VITE_API_URL=http://localhost:5000
VITE_SOCKET_URL=http://localhost:5000
```

## Running Locally

```bash
# Install all dependencies
npm install && npm install --prefix server && npm install --prefix client

# Run backend + frontend together
npm run dev

# Run backend unit tests
npm test --prefix server

# Build frontend for production
npm run build
```

## MongoDB Atlas Setup

1. Create a free cluster at [MongoDB Atlas](https://www.mongodb.com/atlas).
2. Create a database user and whitelist your Render/local IP addresses.
3. Copy the connection string (`mongodb+srv://...`) into `server/.env` as `MONGODB_URI`.

## Deployment (Vercel + Render)

- **Backend (Render)**:
  - Root directory: `server`
  - Build command: `npm install`
  - Start command: `npm start`
  - Set `CLIENT_ORIGIN` to your Vercel URL, `MONGODB_URI`, and `SESSION_SECRET`.
- **Frontend (Vercel)**:
  - Root directory: `client`
  - Build command: `npm run build`
  - Output directory: `dist`
  - Set `VITE_API_URL` and `VITE_SOCKET_URL` to your Render backend URL.
