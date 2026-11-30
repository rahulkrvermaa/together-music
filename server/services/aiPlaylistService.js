const GROQ_CHAT_URL = 'https://api.groq.com/openai/v1/chat/completions';
const GROQ_MODELS = ['openai/gpt-oss-20b', 'qwen/qwen3.8-27b', 'openai/gpt-oss-120b'];

const GEMINI_BASE = 'https://generativelanguage.googleapis.com/v1beta/models';
const GEMINI_MODELS = [
  'gemini-3.5-flash-lite',
  'gemini-3.1-flash-lite',
  'gemini-3.6-flash',
  'gemini-flash-lite-latest',
  'gemini-3.8-flash',
];

const REQUEST_TIMEOUT_MS = 9000;
let groqCooldownUntil = 0;

export function parseAiPlaylistJson(rawText = '') {
  if (!rawText || typeof rawText !== 'string') return null;
  const cleaned = rawText
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim();
  try {
    const raw = JSON.parse(cleaned);
    const parsed = Array.isArray(raw) ? raw[0] : raw;
    const title = typeof parsed?.title === 'string' ? parsed.title.trim().slice(0, 60) : '';
    const description =
      typeof parsed?.description === 'string' ? parsed.description.trim().slice(0, 140) : '';
    const rawList = Array.isArray(parsed?.queries)
      ? parsed.queries
      : Array.isArray(parsed?.songs)
        ? parsed.songs
        : [];
    const queries = rawList
      .map((q) => String(q || '').trim())
      .filter(Boolean)
      .slice(0, 8);
    if (!queries.length) return null;
    return { title, description, queries };
  } catch {
    return null;
  }
}

async function tryGroq(prompt, instruction) {
  const apiKey = (process.env.GROQ_API_KEY || '').trim();
  if (!apiKey || Date.now() < groqCooldownUntil) return null;

  for (const model of GROQ_MODELS) {
    try {
      const res = await fetch(GROQ_CHAT_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model,
          response_format: { type: 'json_object' },
          temperature: 0.6,
          messages: [{ role: 'user', content: instruction }],
        }),
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
      if (res.status === 429 || res.status === 403 || res.status === 402) {
        groqCooldownUntil = Date.now() + 15 * 60 * 1000;
        return null;
      }
      if (!res.ok) continue;
      const json = await res.json();
      const text = json?.choices?.[0]?.message?.content || '';
      const plan = parseAiPlaylistJson(text);
      if (plan) {
        return { ...plan, provider: 'groq', model };
      }
    } catch {
      // try next Groq model
    }
  }
  return null;
}

async function tryGemini(instruction) {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) return null;

  const body = {
    contents: [{ parts: [{ text: instruction }] }],
    generationConfig: {
      responseMimeType: 'application/json',
      temperature: 0.7,
    },
  };

  for (const model of GEMINI_MODELS) {
    try {
      const res = await fetch(
        `${GEMINI_BASE}/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
          signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
        }
      );
      if (!res.ok) continue;
      const json = await res.json();
      const text = json?.candidates?.[0]?.content?.parts?.[0]?.text || '';
      const plan = parseAiPlaylistJson(text);
      if (plan) {
        return { ...plan, provider: 'gemini', model };
      }
    } catch {
      // try next Gemini model
    }
  }
  return null;
}

export async function generateAiPlaylistPlan(prompt) {
  if (!prompt) return null;

  const instruction = `You are a music curator for Indian and global listeners. Given the mood/vibe prompt: "${prompt}", return a JSON object with:
- "title": a short catchy playlist title (2-5 words)
- "description": a 1-sentence description
- "queries": an array of 6 specific, real, well-known "Song Title - Artist" search queries matching that exact mood, language, and era.`;

  // 1. Try Groq first (fast + generous quota)
  const groqPlan = await tryGroq(prompt, instruction);
  if (groqPlan) return groqPlan;

  // 2. Automatically fall back to Gemini if Groq is unavailable or quota-exhausted
  return tryGemini(instruction);
}
