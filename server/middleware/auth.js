import rateLimit from 'express-rate-limit';
import { verifySessionToken } from '../utils/tokens.js';

export function optionalAuth(req, _res, next) {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;
  if (token) {
    const payload = verifySessionToken(token);
    if (payload?.userId) {
      req.user = payload;
    }
  }
  next();
}

export function requireAuth(req, res, next) {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;
  if (!token) {
    return res.status(401).json({ error: 'Authentication token required.' });
  }
  const payload = verifySessionToken(token);
  if (!payload?.userId) {
    return res.status(401).json({ error: 'Invalid or expired session token.' });
  }
  req.user = payload;
  next();
}

export const apiLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 180,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many requests, please slow down.' },
});

export const musicSearchLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Music search rate limit exceeded. Please wait a moment.' },
});
