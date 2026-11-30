import { asyncRoute } from './middleware/asyncRoute.js';
import 'dotenv/config';
import http from 'node:http';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { Server } from 'socket.io';
import { connectDB } from './config/db.js';
import { apiLimiter, optionalAuth, requireAuth } from './middleware/auth.js';
import { createGuestSession, handleGetLibrary, handleSaveLibrary } from './controllers/roomController.js';
import roomRoutes from './routes/roomRoutes.js';
import musicRoutes from './routes/musicRoutes.js';
import { purgeRoomEphemeralState, registerRoomSockets } from './sockets/roomSocket.js';
import { cleanupStaleRooms } from './services/roomStore.js';

const PORT = Number(process.env.PORT) || 5000;
const CLIENT_ORIGINS = (process.env.CLIENT_ORIGIN || 'http://localhost:5173')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

const app = express();
app.set('trust proxy', 1);
const server = http.createServer(app);

const io = new Server(server, {
  cors: {
    origin: CLIENT_ORIGINS,
    methods: ['GET', 'POST'],
    credentials: true,
  },
});
app.set('io', io);

app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  })
);
app.use(
  cors({
    origin: CLIENT_ORIGINS,
    credentials: true,
  })
);
app.use(express.json({ limit: '256kb' }));
app.use('/api', apiLimiter);

app.get('/', (_req, res) => {
  res.json({ ok: true, service: 'together-server', health: '/api/health' });
});

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'together-server', timestamp: Date.now() });
});

app.post('/api/auth/guest', optionalAuth, asyncRoute(createGuestSession));
app.get('/api/library', requireAuth, asyncRoute(handleGetLibrary));
app.put('/api/library', requireAuth, asyncRoute(handleSaveLibrary));
app.use('/api/rooms', optionalAuth, roomRoutes);
app.use('/api/music', musicRoutes);

app.use((err, _req, res, _next) => {
  if (err.status === 503) return res.status(503).json({ error: err.message });
  console.error('[Server Error]', err.name);
  res.status(500).json({ error: 'Internal server error.' });
});

registerRoomSockets(io);

async function start() {
  server.on('error', (err) => {
    console.error('[TOGETHER] HTTP server error:', err?.message || err);
    if (err?.code === 'EADDRINUSE') {
      process.exit(1);
    }
  });

  await connectDB();
  server.listen(PORT, '0.0.0.0', () => {
    console.log(`[TOGETHER] Server listening on http://0.0.0.0:${PORT}`);
  });

  setInterval(() => {
    cleanupStaleRooms()
      .then((ids) => purgeRoomEphemeralState(ids))
      .catch((err) => console.error('[Cleanup]', err?.message || err));
  }, 1000 * 60 * 30);
}

start().catch((err) => {
  console.error('[TOGETHER] Fatal startup error:', err?.message || err);
  process.exit(1);
});
