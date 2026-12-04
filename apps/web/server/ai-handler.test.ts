// @vitest-environment node
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { handle, MemoryQuota } from './ai-handler';
import type { ApiEnv } from './ai-handler';
import { GROQ_URL, GROQ_TEXT, GROQ_VISION } from './groq';
import entry from './entry';

const SELF = 'https://possessed.vercel.app';

function groqReply(content: string, status = 200) {
  return new Response(JSON.stringify({ choices: [{ message: { content } }] }), {
    status, headers: { 'content-type': 'application/json' },
  });
}

const post = (route: string, body: unknown, origin: string | null = SELF, viaRewrite = false) =>
  new Request(viaRewrite ? `${SELF}/api/ai?route=${route}` : `${SELF}/api/${route}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...(origin ? { origin } : {}) },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });

const IMG = btoa('fake-jpeg-bytes');

let fetchMock: ReturnType<typeof vi.fn>;
let env: ApiEnv;
let quota: MemoryQuota;

beforeEach(() => {
  fetchMock = vi.fn(async () => groqReply('A lit pillar candle'));
  vi.stubGlobal('fetch', fetchMock);
  env = { GROQ_API_KEY: 'test-key', DAILY_CAP: '5', ALLOWED_ORIGINS: 'https://partner.example' };
  quota = new MemoryQuota(5);
});

afterEach(() => vi.unstubAllGlobals());

describe('routing', () => {
  it('reports health without exposing the key', async () => {
    const res = await handle(new Request(`${SELF}/api/health`), env, quota);
    const body = await res.json();
    expect(body).toEqual({ ok: true, groq: true, cap: 5 });
    expect(JSON.stringify(body)).not.toContain('test-key');
  });

  it('routes by ?route= after a Vercel rewrite, and by path in local dev', async () => {
    expect((await handle(post('name-element', { html: '<b></b>' }, SELF, true), env, quota)).status).toBe(200);
    expect((await handle(post('name-element', { html: '<b></b>' }), env, quota)).status).toBe(200);
    expect((await handle(new Request(`${SELF}/api/ai?route=health`), env, quota)).status).toBe(200);
  });

  it('404s unknown routes and 405s wrong methods', async () => {
    expect((await handle(new Request(`${SELF}/api/nope`), env, quota)).status).toBe(404);
    expect((await handle(new Request(`${SELF}/api/name-element`), env, quota)).status).toBe(405);
    expect((await handle(post('health', {}), env, quota)).status).toBe(405);
  });

  it('the entry turns crashes into 500', async () => {
    // A malformed request makes the handler throw; the entry must still answer.
    const broken = { url: 'not a valid url', method: 'GET', headers: new Headers() } as unknown as Request;
    const res = await entry.fetch(broken);
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: 'Internal error' });
  });
});

describe('CORS', () => {
  it('allows same origin, localhost, configured origins and extensions', async () => {
    for (const origin of [SELF, 'http://localhost:5173', 'https://partner.example', 'chrome-extension://abc']) {
      const res = await handle(
        new Request(`${SELF}/api/name-element`, { method: 'OPTIONS', headers: { origin } }), env, quota);
      expect(res.status).toBe(204);
      expect(res.headers.get('access-control-allow-origin')).toBe(origin);
    }
  });

  it('refuses other sites, but allows server-side callers with no Origin', async () => {
    const evil = await handle(post('name-element', { html: '<b></b>' }, 'https://evil.test'), env, quota);
    expect(evil.status).toBe(403);
    expect(evil.headers.get('access-control-allow-origin')).toBeNull();
    expect((await handle(post('name-element', { html: '<b></b>' }, null), env, quota)).status).toBe(200);
  });
});

describe('validation', () => {
  it.each([
    ['describe-image', '{not json', 400],
    ['describe-image', { context: 'x' }, 400],
    ['describe-image', { imageBase64: 'not base64!!' }, 400],
    ['describe-image', { imageBase64: IMG, context: 'x'.repeat(601) }, 400],
    ['name-element', { html: '' }, 400],
    ['name-element', { html: 'x'.repeat(1501) }, 400],
    ['name-element', [1, 2], 400],
  ])('%s %j → %i, without calling Groq', async (route, body, status) => {
    expect((await handle(post(route, body as never), env, quota)).status).toBe(status);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('rejects bodies over 1 MB', async () => {
    const res = await handle(post('describe-image', { imageBase64: 'A'.repeat(1_000_100) }), env, quota);
    expect(res.status).toBe(413);
  });

  it('accepts a data: prefix on the image', async () => {
    expect((await handle(post('describe-image', { imageBase64: `data:image/jpeg;base64,${IMG}` }), env, quota)).status)
      .toBe(200);
  });
});

describe('Groq', () => {
  it('sends images to the vision model with thinking turned off', async () => {
    const res = await handle(post('describe-image', { imageBase64: IMG, context: 'Candle shop' }), env, quota);
    expect(await res.json()).toEqual({ text: 'A lit pillar candle', decorative: false, backend: 'groq' });
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe(GROQ_URL);
    const sent = JSON.parse(String((init as RequestInit).body));
    expect(sent.model).toBe(GROQ_VISION);
    expect(sent.reasoning_effort).toBe('none');
    expect(JSON.stringify(sent.messages)).toContain('data:image/jpeg;base64,');
    expect((init as RequestInit).headers).toMatchObject({ authorization: 'Bearer test-key' });
  });

  it('sends names to the text model without reasoning output', async () => {
    fetchMock.mockResolvedValueOnce(groqReply('Open cart'));
    const res = await handle(post('name-element', { html: '<button class="icon-cart"></button>' }), env, quota);
    expect(await res.json()).toEqual({ name: 'Open cart', backend: 'groq' });
    const sent = JSON.parse(String((fetchMock.mock.calls[0]![1] as RequestInit).body));
    expect(sent.model).toBe(GROQ_TEXT);
    expect(sent.include_reasoning).toBe(false);
  });

  it('maps DECORATIVE to decorative: true', async () => {
    fetchMock.mockResolvedValue(groqReply('DECORATIVE'));
    const res = await handle(post('describe-image', { imageBase64: IMG }), env, quota);
    expect(await res.json()).toEqual({ text: '', decorative: true, backend: 'groq' });
  });

  it.each([
    ['rate limit', () => groqReply('', 429)],
    ['outage', () => groqReply('', 503)],
    ['bad key', () => groqReply('', 401)],
    ['generic answer', () => groqReply('Button')],
    ['network error', () => { throw new TypeError('fetch failed'); }],
  ])('returns 429 on %s so the client uses its heuristic', async (_name, reply) => {
    fetchMock.mockImplementation(async () => reply());
    expect((await handle(post('name-element', { html: '<button></button>' }), env, quota)).status).toBe(429);
  });

  it('returns 429 without calling Groq when no key is set', async () => {
    delete env.GROQ_API_KEY;
    expect((await handle(post('name-element', { html: '<button></button>' }), env, quota)).status).toBe(429);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('daily cap', () => {
  it('counts calls per UTC day and returns 429 past the cap', async () => {
    const day = new Date('2026-12-01T10:00:00Z');
    for (let i = 0; i < 5; i++) {
      expect((await handle(post('name-element', { html: '<b></b>' }), env, quota, day)).status).toBe(200);
    }
    expect((await handle(post('name-element', { html: '<b></b>' }), env, quota, day)).status).toBe(429);
    expect(fetchMock).toHaveBeenCalledTimes(5);
    const next = new Date('2026-12-02T00:00:01Z');
    expect((await handle(post('name-element', { html: '<b></b>' }), env, quota, next)).status).toBe(200);
  });

  it('does not count invalid requests', async () => {
    const q = new MemoryQuota(1);
    await handle(post('name-element', { html: '' }), env, q);
    expect((await handle(post('name-element', { html: '<b></b>' }), env, q)).status).toBe(200);
  });
});
