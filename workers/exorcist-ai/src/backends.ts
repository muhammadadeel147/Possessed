/**
 * Two backends behind one interface:
 *   1. Groq (OpenAI-compatible API, key in the GROQ_API_KEY secret)
 *   2. Workers AI (the AI binding)
 * The prompts and post-processing are imported from core, so every tier
 * follows the same rules.
 */

import { altTextPrompt, nameElementPrompt } from '../../../packages/core/src/ai/prompts';

export type BackendId = 'groq' | 'workers-ai';

export interface AiBinding {
  run(model: string, input: Record<string, unknown>): Promise<unknown>;
}

export interface BackendEnv {
  AI?: AiBinding;
  GROQ_API_KEY?: string;
}

export const GROQ_URL = 'https://api.groq.com/openai/v1/chat/completions';
export const GROQ_VISION = 'qwen/qwen3.8-27b';
export const GROQ_TEXT = 'openai/gpt-oss-20b';
export const CF_VISION = '@cf/meta/llama-3.2-11b-vision-instruct';
export const CF_TEXT = '@cf/meta/llama-3.1-8b-instruct';

const GROQ_TIMEOUT_MS = 12_000;

export class BackendUnavailable extends Error {}

async function groqChat(env: BackendEnv, body: Record<string, unknown>): Promise<string> {
  if (!env.GROQ_API_KEY) throw new BackendUnavailable('GROQ_API_KEY not set');
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), GROQ_TIMEOUT_MS);
  try {
    const res = await fetch(GROQ_URL, {
      method: 'POST',
      headers: { authorization: `Bearer ${env.GROQ_API_KEY}`, 'content-type': 'application/json' },
      body: JSON.stringify(body),
      signal: ac.signal,
    });
    if (!res.ok) throw new BackendUnavailable(`groq ${res.status}`);
    const json = (await res.json()) as { choices?: { message?: { content?: unknown } }[] };
    const content = json.choices?.[0]?.message?.content;
    return typeof content === 'string' ? content : '';
  } catch (err) {
    throw err instanceof BackendUnavailable ? err : new BackendUnavailable(String(err));
  } finally {
    clearTimeout(timer);
  }
}

async function workersAi(env: BackendEnv, model: string, input: Record<string, unknown>): Promise<string> {
  if (!env.AI) throw new BackendUnavailable('AI binding missing');
  try {
    const out = (await env.AI.run(model, input)) as { response?: unknown } | null;
    return typeof out?.response === 'string' ? out.response : '';
  } catch (err) {
    throw new BackendUnavailable(String(err));
  }
}

export function base64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

const LICENCE_ERROR = /agree|licen[cs]e|5016/i;

export const groq = {
  describeImage(env: BackendEnv, imageBase64: string, context: string): Promise<string> {
    return groqChat(env, {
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
  },
  nameElement(env: BackendEnv, html: string, context: string): Promise<string> {
    return groqChat(env, {
      model: GROQ_TEXT,
      messages: [{ role: 'user', content: nameElementPrompt(html, context) }],
      include_reasoning: false,
      reasoning_effort: 'low',
      temperature: 0.2,
      max_completion_tokens: 300,
    });
  },
};

export const cloudflare = {
  async describeImage(env: BackendEnv, imageBase64: string, context: string): Promise<string> {
    const input = {
      prompt: altTextPrompt(context),
      image: Array.from(base64ToBytes(imageBase64)),
      max_tokens: 120,
      temperature: 0.2,
    };
    try {
      return await workersAi(env, CF_VISION, input);
    } catch (err) {
      if (!LICENCE_ERROR.test(String(err))) throw err;
      // One-time Meta licence acceptance, then retry once.
      await workersAi(env, CF_VISION, { prompt: 'agree' }).catch(() => '');
      return workersAi(env, CF_VISION, input);
    }
  },
  nameElement(env: BackendEnv, html: string, context: string): Promise<string> {
    return workersAi(env, CF_TEXT, {
      messages: [{ role: 'user', content: nameElementPrompt(html, context) }],
      max_tokens: 60,
      temperature: 0.2,
    });
  },
};
