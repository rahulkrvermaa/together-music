import axios from 'axios';

const API_BASE = import.meta.env.VITE_API_URL || '';

export const api = axios.create({
  baseURL: `${API_BASE}/api`,
  timeout: 12000,
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('together_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

export function resolveMediaUrl(path) {
  if (!path) return '';
  if (path.startsWith('http://') || path.startsWith('https://')) return path;
  return `${API_BASE}${path}`;
}

export async function ensureGuestSession(displayName) {
  const existingToken = localStorage.getItem('together_token');
  const existingUser = localStorage.getItem('together_user');
  if (existingToken && existingUser && !displayName) {
    try {
      return JSON.parse(existingUser);
    } catch {
      // fall through to refresh
    }
  }
  const { data } = await api.post('/auth/guest', {
    displayName: displayName || 'Listener',
  });
  const { token, ...userProfile } = data;
  localStorage.setItem('together_token', token);
  localStorage.setItem('together_user', JSON.stringify(userProfile));
  return userProfile;
}
