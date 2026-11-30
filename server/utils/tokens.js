import crypto from 'node:crypto';
import { customAlphabet } from 'nanoid';

const roomAlphabet = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
const generateCode = customAlphabet(roomAlphabet, 8);
const generateUserId = customAlphabet('0123456789abcdefghijklmnopqrstuvwxyz', 16);

function getSecret() {
  return process.env.SESSION_SECRET || 'together-dev-secret-change-in-production';
}

export function createRoomId() {
  return generateCode();
}

export function createUserId() {
  return `usr_${generateUserId()}`;
}

export function isValidRoomId(roomId) {
  return typeof roomId === 'string' && /^[A-Za-z0-9_-]{4,24}$/.test(roomId);
}

const DEFAULT_TOKEN_TTL_MS = 1000 * 60 * 60 * 24 * 30; // 30 days

export function signSessionToken(payload) {
  const enriched = {
    ...payload,
    exp: payload.exp || Date.now() + DEFAULT_TOKEN_TTL_MS,
  };
  const data = Buffer.from(JSON.stringify(enriched), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', getSecret()).update(data).digest('base64url');
  return `${data}.${sig}`;
}

export function verifySessionToken(token) {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [data, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', getSecret()).update(data).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(data, 'base64url').toString('utf8'));
    if (parsed?.exp && Date.now() > parsed.exp) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function hashToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}
