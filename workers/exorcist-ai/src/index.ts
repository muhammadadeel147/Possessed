/**
 * exorcist-ai — free cloud fallback for Possessed.
 *
 *   POST /describe-image { imageBase64, context } → { text, decorative, backend }
 *   POST /name-element   { html, context }        → { name, backend }
 *   GET  /health                                  → { ok, backends, cap }
 *
 * Groq first, Workers AI when Groq is rate-limited, down or unconfigured.
 * 429 when the daily cap is reached or no backend gave a usable answer, so the
 * client falls through to its heuristic tier.
 */

import { postProcess } from '../../../packages/core/src/ai/prompts';
import { cloudflare, groq, BackendUnavailable } from './backends';
import type { AiBinding, BackendId } from './backends';

export interface KvLike {
  get(key: string): Promise<string | null>;
  put(key: string, value: string, options?: { expirationTtl?: number }): Promise<void>;
}

export interface Env {
  AI?: AiBinding;
  RATE_LIMIT?: KvLike;
  GROQ_API_KEY?: string;
  DAILY_CAP?: string;
  /** Comma-separated web origins allowed besides localhost and chrome-extension://. */
  ALLOWED_ORIGINS?: string;
}

const MAX_BODY = 1_000_000;
const MAX_CONTEXT = 600;
const MAX_HTML = 1500;
const BASE64 = /^[A-Za-z0-9+/]+={0,2}$/;

// ── CORS ───────────────────────────────────────────────────────────────────

function allowedOrigin(origin: string | null, env: Env): string | null {
  if (!origin) return null;
  if (origin.startsWith('chrome-extension://')) return origin;
  if (/^https?:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?$/.test(origin)) return origin;
  const list = (env.ALLOWED_ORIGINS ?? '').split(',').map((s) => s.trim()).filter(Boolean);
  return list.includes(origin) ? origin : null;
}

function corsHeaders(origin: string | null): Record<string, string> {
  const h: Record<string, string> = { vary: 'Origin' };
  if (origin) {
    h['access-control-allow-origin'] = origin;
    h['access-control-allow-methods'] = 'GET, POST, OPTIONS';
    h['access-control-allow-headers'] = 'content-type';
    h['access-control-max-age'] = '86400';
  }
  return h;
}

function json(status: number, body: unknown, origin: string | null): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json', ...corsHeaders(origin) },
  });
}

// ── Daily cap ──────────────────────────────────────────────────────────────

function todayKey(now: Date): string {
  return `calls:${now.toISOString().slice(0, 10)}`;
}

function capOf(env: Env): number {
  const n = Number.parseInt(env.DAILY_CAP ?? '800', 10);
  return Number.isFinite(n) && n > 0 ? n : 800;
}

/** Reserve one call for today. KV is eventually consistent, so the cap is approximate. */
async function takeQuota(env: Env, now: Date): Promise<boolean> {
  if (!env.RATE_LIMIT) return true;
  const key = todayKey(now);
  const used = Number.parseInt((await env.RATE_LIMIT.get(key)) ?? '0', 10) || 0;
  if (used >= capOf(env)) return false;
  await env.RATE_LIMIT.put(key, String(used + 1), { expirationTtl: 2 * 24 * 60 * 60 });
  return true;
}

// ── Body parsing and validation ────────────────────────────────────────────

type Parsed<T> = { ok: true; value: T } | { ok: false; status: number; error: string };

async function readJson(request: Request): Promise<Parsed<Record<string, unknown>>> {
  const declared = Number(request.headers.get('content-length') ?? '0');
  if (declared > MAX_BODY) return { ok: false, status: 413, error: 'Body too large' };
  const text = await request.text();
  if (text.length > MAX_BODY) return { ok: false, status: 413, error: 'Body too large' };
  try {
    const value: unknown = JSON.parse(text);
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      return { ok: false, status: 400, error: 'Expected a JSON object' };
    }
    return { ok: true, value: value as Record<string, unknown> };
  } catch {
    return { ok: false, status: 400, error: 'Invalid JSON' };
  }
}

function readContext(body: Record<string, unknown>): Parsed<string> {
  const context = body.context ?? '';
  if (typeof context !== 'string') return { ok: false, status: 400, error: 'context must be a string' };
  if (context.length > MAX_CONTEXT) return { ok: false, status: 400, error: `context exceeds ${MAX_CONTEXT} chars` };
  return { ok: true, value: context };
}

function readImage(body: Record<string, unknown>): Parsed<string> {
  let b64 = body.imageBase64;
  if (typeof b64 !== 'string' || !b64) return { ok: false, status: 400, error: 'imageBase64 is required' };
  b64 = b64.replace(/^data:image\/[a-z+.-]+;base64,/i, '').replace(/\s+/g, '');
  if (!BASE64.test(b64 as string)) return { ok: false, status: 400, error: 'imageBase64 is not base64' };
  return { ok: true, value: b64 as string };
}

function readHtml(body: Record<string, unknown>): Parsed<string> {
  const html = body.html;
  if (typeof html !== 'string' || !html.trim()) return { ok: false, status: 400, error: 'html is required' };
  if (html.length > MAX_HTML) return { ok: false, status: 400, error: `html exceeds ${MAX_HTML} chars` };
  return { ok: true, value: html };
}

// ── Backend chain ──────────────────────────────────────────────────────────

interface Attempt {
  backend: BackendId;
  run: () => Promise<string>;
}

/** Try each backend; skip unavailable ones and answers postProcess rejects. */
async function firstUsable(
  attempts: Attempt[],
  kind: 'alt' | 'name',
): Promise<{ text: string; decorative: boolean; backend: BackendId } | null> {
  for (const a of attempts) {
    try {
      const clean = postProcess(await a.run(), kind);
      if (clean) return { ...clean, backend: a.backend };
    } catch (err) {
      if (!(err instanceof BackendUnavailable)) throw err;
    }
  }
  return null;
}

// ── Handler ────────────────────────────────────────────────────────────────

export async function handle(request: Request, env: Env, now: Date = new Date()): Promise<Response> {
  const url = new URL(request.url);
  const requestOrigin = request.headers.get('origin');
  const origin = allowedOrigin(requestOrigin, env);

  if (request.method === 'OPTIONS') {
    return new Response(null, { status: origin ? 204 : 403, headers: corsHeaders(origin) });
  }

  if (url.pathname === '/health' && request.method === 'GET') {
    return json(200, {
      ok: true,
      backends: { groq: !!env.GROQ_API_KEY, workersAi: !!env.AI },
      cap: capOf(env),
    }, origin);
  }

  const isDescribe = url.pathname === '/describe-image';
  const isName = url.pathname === '/name-element';
  if (!isDescribe && !isName) return json(404, { error: 'Not found' }, origin);
  if (request.method !== 'POST') return json(405, { error: 'Use POST' }, origin);
  // Browsers from unknown sites are refused; server-side callers (no Origin) are allowed.
  if (requestOrigin && !origin) return json(403, { error: 'Origin not allowed' }, null);

  const body = await readJson(request);
  if (!body.ok) return json(body.status, { error: body.error }, origin);
  const context = readContext(body.value);
  if (!context.ok) return json(context.status, { error: context.error }, origin);

  if (isDescribe) {
    const image = readImage(body.value);
    if (!image.ok) return json(image.status, { error: image.error }, origin);
    if (!(await takeQuota(env, now))) return json(429, { error: 'Daily cap reached' }, origin);
    const result = await firstUsable(
      [
        { backend: 'groq', run: () => groq.describeImage(env, image.value, context.value) },
        { backend: 'workers-ai', run: () => cloudflare.describeImage(env, image.value, context.value) },
      ],
      'alt',
    );
    if (!result) return json(429, { error: 'No backend produced a usable answer' }, origin);
    return json(200, { text: result.text, decorative: result.decorative, backend: result.backend }, origin);
  }

  const html = readHtml(body.value);
  if (!html.ok) return json(html.status, { error: html.error }, origin);
  if (!(await takeQuota(env, now))) return json(429, { error: 'Daily cap reached' }, origin);
  const result = await firstUsable(
    [
      { backend: 'groq', run: () => groq.nameElement(env, html.value, context.value) },
      { backend: 'workers-ai', run: () => cloudflare.nameElement(env, html.value, context.value) },
    ],
    'name',
  );
  if (!result) return json(429, { error: 'No backend produced a usable answer' }, origin);
  return json(200, { name: result.text, backend: result.backend }, origin);
}

export default {
  fetch(request: Request, env: Env): Promise<Response> {
    return handle(request, env).catch(() => json(500, { error: 'Internal error' }, null));
  },
};
