/**
 * Cloud AI endpoint for Possessed, served as one Vercel function.
 *
 *   POST /api/describe-image { imageBase64, context } → { text, decorative, backend }
 *   POST /api/name-element   { html, context }        → { name, backend }
 *   GET  /api/health                                  → { ok, groq, cap }
 *
 * Returns 429 when the daily cap is reached or Groq gives no usable answer,
 * so the client falls through to its heuristic tier.
 */

import { postProcess } from '../../../packages/core/src/ai/prompts';
import * as groq from './groq';
import { BackendUnavailable } from './groq';

export interface ApiEnv {
  GROQ_API_KEY?: string;
  DAILY_CAP?: string;
  /** Extra comma-separated web origins (same origin, localhost and chrome-extension:// are always allowed). */
  ALLOWED_ORIGINS?: string;
}

export interface QuotaPort {
  take(now: Date): boolean;
}

/**
 * Daily call cap held in memory. Each server instance counts on its own and the
 * count resets when an instance restarts, so it is a soft guard. Groq's own
 * rate limits are the hard limit.
 */
export class MemoryQuota implements QuotaPort {
  private day = '';
  private used = 0;
  constructor(private readonly cap: number) {}
  take(now: Date): boolean {
    const day = now.toISOString().slice(0, 10);
    if (day !== this.day) {
      this.day = day;
      this.used = 0;
    }
    if (this.used >= this.cap) return false;
    this.used++;
    return true;
  }
}

export function capOf(env: ApiEnv): number {
  const n = Number.parseInt(env.DAILY_CAP ?? '800', 10);
  return Number.isFinite(n) && n > 0 ? n : 800;
}

const MAX_BODY = 1_000_000;
const MAX_CONTEXT = 600;
const MAX_HTML = 1500;
const BASE64 = /^[A-Za-z0-9+/]+={0,2}$/;

// ── CORS ───────────────────────────────────────────────────────────────────

function allowedOrigin(origin: string | null, selfOrigin: string, env: ApiEnv): string | null {
  if (!origin) return null;
  if (origin === selfOrigin) return origin;
  if (origin.startsWith('chrome-extension://')) return origin;
  if (/^https?:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?$/.test(origin)) return origin;
  const list = (env.ALLOWED_ORIGINS ?? '').split(',').map((s) => s.trim()).filter(Boolean);
  return list.includes(origin) ? origin : null;
}

function corsHeaders(origin: string | null): Record<string, string> {
  const h: Record<string, string> = { vary: 'Origin', 'cache-control': 'no-store' };
  if (origin) {
    h['access-control-allow-origin'] = origin;
    h['access-control-allow-methods'] = 'GET, POST, OPTIONS';
    h['access-control-allow-headers'] = 'content-type';
    h['access-control-max-age'] = '86400';
  }
  return h;
}

export function json(status: number, body: unknown, origin: string | null = null): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json', ...corsHeaders(origin) },
  });
}

// ── Validation ─────────────────────────────────────────────────────────────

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
  const raw = body.imageBase64;
  if (typeof raw !== 'string' || !raw) return { ok: false, status: 400, error: 'imageBase64 is required' };
  const b64 = raw.replace(/^data:image\/[a-z+.-]+;base64,/i, '').replace(/\s+/g, '');
  if (!BASE64.test(b64)) return { ok: false, status: 400, error: 'imageBase64 is not base64' };
  return { ok: true, value: b64 };
}

function readHtml(body: Record<string, unknown>): Parsed<string> {
  const html = body.html;
  if (typeof html !== 'string' || !html.trim()) return { ok: false, status: 400, error: 'html is required' };
  if (html.length > MAX_HTML) return { ok: false, status: 400, error: `html exceeds ${MAX_HTML} chars` };
  return { ok: true, value: html };
}

/** Run one Groq call and clean its answer. Null means "fall through to the heuristic". */
async function ask(run: () => Promise<string>, kind: 'alt' | 'name') {
  try {
    return postProcess(await run(), kind);
  } catch (err) {
    if (err instanceof BackendUnavailable) return null;
    throw err;
  }
}

/** Route name from `?route=` (after a Vercel rewrite) or from the path. */
function routeOf(url: URL): string {
  return url.searchParams.get('route') ?? url.pathname.replace(/^\/api\/?/, '').replace(/\/+$/, '');
}

// ── Handler ────────────────────────────────────────────────────────────────

export async function handle(
  request: Request,
  env: ApiEnv,
  quota: QuotaPort,
  now: Date = new Date(),
): Promise<Response> {
  const url = new URL(request.url);
  const requestOrigin = request.headers.get('origin');
  const origin = allowedOrigin(requestOrigin, url.origin, env);
  const route = routeOf(url);

  if (request.method === 'OPTIONS') {
    return new Response(null, { status: origin ? 204 : 403, headers: corsHeaders(origin) });
  }

  if (route === 'health') {
    if (request.method !== 'GET') return json(405, { error: 'Use GET' }, origin);
    return json(200, { ok: true, groq: !!env.GROQ_API_KEY, cap: capOf(env) }, origin);
  }

  if (route !== 'describe-image' && route !== 'name-element') return json(404, { error: 'Not found' }, origin);
  if (request.method !== 'POST') return json(405, { error: 'Use POST' }, origin);
  // Browsers on unknown sites are refused. Server-side callers send no Origin and are allowed.
  if (requestOrigin && !origin) return json(403, { error: 'Origin not allowed' });

  const body = await readJson(request);
  if (!body.ok) return json(body.status, { error: body.error }, origin);
  const context = readContext(body.value);
  if (!context.ok) return json(context.status, { error: context.error }, origin);

  if (route === 'describe-image') {
    const image = readImage(body.value);
    if (!image.ok) return json(image.status, { error: image.error }, origin);
    if (!quota.take(now)) return json(429, { error: 'Daily cap reached' }, origin);
    const clean = await ask(() => groq.describeImage(env.GROQ_API_KEY, image.value, context.value), 'alt');
    if (!clean) return json(429, { error: 'No usable answer from Groq' }, origin);
    return json(200, { text: clean.text, decorative: clean.decorative, backend: 'groq' }, origin);
  }

  const html = readHtml(body.value);
  if (!html.ok) return json(html.status, { error: html.error }, origin);
  if (!quota.take(now)) return json(429, { error: 'Daily cap reached' }, origin);
  const clean = await ask(() => groq.nameElement(env.GROQ_API_KEY, html.value, context.value), 'name');
  if (!clean) return json(429, { error: 'No usable answer from Groq' }, origin);
  return json(200, { name: clean.text, backend: 'groq' }, origin);
}
