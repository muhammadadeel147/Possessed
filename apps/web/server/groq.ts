/**
 * Groq backend (OpenAI-compatible API). The key comes from the GROQ_API_KEY
 * environment variable on the server. It never reaches the browser.
 */

import { altTextPrompt, nameElementPrompt } from '../../../packages/core/src/ai/prompts';

export const GROQ_URL = 'https://api.groq.com/openai/v1/chat/completions';
export const GROQ_VISION = 'qwen/qwen3.8-27b';
export const GROQ_TEXT = 'openai/gpt-oss-20b';

const TIMEOUT_MS = 12_000;

/** Groq could not give an answer (no key, rate limit, outage, timeout). */
export class BackendUnavailable extends Error {}

async function chat(apiKey: string | undefined, body: Record<string, unknown>): Promise<string> {
  if (!apiKey) throw new BackendUnavailable('GROQ_API_KEY not set');
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(GROQ_URL, {
      method: 'POST',
      headers: { authorization: `Bearer ${apiKey}`, 'content-type': 'application/json' },
      body: JSON.stringify(body),
      signal: ac.signal,
    });
    if (!res.ok) {
      // Groq's error body describes the request problem (never the key). Log it server-side only.
      const detail = (await res.text().catch(() => '')).slice(0, 300);
      console.warn(`[possessed/api] Groq ${res.status} for ${String(body.model)}: ${detail}`);
      throw new BackendUnavailable(`groq ${res.status}`);
    }
    const json = (await res.json()) as { choices?: { message?: { content?: unknown } }[] };
    const content = json.choices?.[0]?.message?.content;
    return typeof content === 'string' ? content : '';
  } catch (err) {
    throw err instanceof BackendUnavailable ? err : new BackendUnavailable(String(err));
  } finally {
    clearTimeout(timer);
  }
}

export function describeImage(apiKey: string | undefined, imageBase64: string, context: string): Promise<string> {
  return chat(apiKey, {
    model: GROQ_VISION,
    messages: [
      {
        role: 'user',
        content: [
          { type: 'text', text: altTextPrompt(context) },
          { type: 'image_url', image_url: { url: `data:image/jpeg;base64,${imageBase64}` } },
        ],
      },
    ],
    reasoning_effort: 'none',
    temperature: 0.2,
    max_completion_tokens: 120,
  });
}

export function nameElement(apiKey: string | undefined, html: string, context: string): Promise<string> {
  return chat(apiKey, {
    model: GROQ_TEXT,
    messages: [{ role: 'user', content: nameElementPrompt(html, context) }],
    include_reasoning: false,
    reasoning_effort: 'low',
    temperature: 0.2,
    max_completion_tokens: 300,
  });
}
