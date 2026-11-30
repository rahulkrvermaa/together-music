const GEMINI_BASE = 'https://generativelanguage.googleapis.com/v1beta/models';
const MODELS = [
  'gemini-3.5-flash-lite',
  'gemini-3.1-flash-lite',
  'gemini-3.6-flash',
  'gemini-flash-lite-latest',
  'gemini-3.8-flash',
];
const REQUEST_TIMEOUT_MS = 9000;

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

export async function generateAiPlaylistPlan(prompt) {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey || !prompt) return null;

  const instruction = `You are a music curator for Indian and global listeners. Given the mood/vibe prompt: "${prompt}", return a JSON object with:
- "title": a short catchy playlist title (2-5 words)
- "description": a 1-sentence description
- "queries": an array of 6 specific "Song Title - Artist" search queries matching that exact mood, language, and era.`;

  const body = {
    contents: [{ parts: [{ text: instruction }] }],
    generationConfig: {
      responseMimeType: 'application/json',
      temperature: 0.7,
    },
  };

  for (const model of MODELS) {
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
        return { ...plan, model };
      }
    } catch {
      // try next model
    }
  }
  return null;
}
