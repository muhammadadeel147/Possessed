import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import worker, { handle } from './index';
import type { Env, KvLike } from './index';
import { GROQ_URL, GROQ_TEXT, GROQ_VISION, CF_TEXT, CF_VISION } from './backends';

function memoryKv(): KvLike & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return { data, get: async (k) => data.get(k) ?? null, put: async (k, v) => { data.set(k, v); } };
}

function groqReply(content: string, status = 200) {
  return new Response(JSON.stringify({ choices: [{ message: { content } }] }), {
    status, headers: { 'content-type': 'application/json' },
  });
}

const post = (path: string, body: unknown, origin = 'http://localhost:5173') =>
  new Request(`https://w.test${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });

const IMG = btoa('fake-jpeg-bytes');

let fetchMock: ReturnType<typeof vi.fn>;
let aiRun: ReturnType<typeof vi.fn>;
let env: Env;

beforeEach(() => {
  fetchMock = vi.fn(async () => groqReply('A lit pillar candle'));
  vi.stubGlobal('fetch', fetchMock);
  aiRun = vi.fn(async () => ({ response: 'Fallback answer' }));
  env = { AI: { run: aiRun }, RATE_LIMIT: memoryKv(), GROQ_API_KEY: 'test-key', DAILY_CAP: '5', ALLOWED_ORIGINS: 'https://possessed.pages.dev' };
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('routing and health', () => {
  it('reports health without exposing the key', async () => {
    const res = await handle(new Request('https://w.test/health'), env);
    const body = await res.json();
    expect(body).toEqual({ ok: true, backends: { groq: true, workersAi: true }, cap: 5 });
    expect(JSON.stringify(body)).not.toContain('test-key');
  });

  it('404s unknown paths and 405s GET on endpoints', async () => {
    expect((await handle(new Request('https://w.test/nope'), env)).status).toBe(404);
    expect((await handle(new Request('https://w.test/name-element'), env)).status).toBe(405);
  });

  it('the default export turns crashes into 500', async () => {
    const bad = { ...env, RATE_LIMIT: { get: async () => { throw new Error('kv down'); }, put: async () => {} } };
    const res = await worker.fetch(post('/name-element', { html: '<button></button>' }), bad);
    expect(res.status).toBe(500);
  });
});

describe('CORS', () => {
  it('allows localhost, the configured origin and extensions; rejects others', async () => {
    for (const origin of ['http://localhost:5173', 'https://possessed.pages.dev', 'chrome-extension://abcdef']) {
      const res = await handle(new Request('https://w.test/name-element', { method: 'OPTIONS', headers: { origin } }), env);
      expect(res.status).toBe(204);
      expect(res.headers.get('access-control-allow-origin')).toBe(origin);
    }
    const evil = await handle(post('/name-element', { html: '<b></b>' }, 'https://evil.test'), env);
    expect(evil.status).toBe(403);
    expect(evil.headers.get('access-control-allow-origin')).toBeNull();
  });
});

describe('validation', () => {
  it.each([
    ['/describe-image', '{not json', 400],
    ['/describe-image', { context: 'x' }, 400],
    ['/describe-image', { imageBase64: 'not base64!!' }, 400],
    ['/describe-image', { imageBase64: IMG, context: 'x'.repeat(601) }, 400],
    ['/name-element', { html: '' }, 400],
    ['/name-element', { html: 'x'.repeat(1501) }, 400],
    ['/name-element', [1, 2], 400],
  ])('%s %j → %i', async (path, body, status) => {
    expect((await handle(post(path, body as never), env)).status).toBe(status);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('rejects bodies over 1 MB', async () => {
    const res = await handle(post('/describe-image', { imageBase64: 'A'.repeat(1_000_100) }), env);
    expect(res.status).toBe(413);
  });

  it('accepts a data: prefix on the image', async () => {
    const res = await handle(post('/describe-image', { imageBase64: `data:image/jpeg;base64,${IMG}` }), env);
    expect(res.status).toBe(200);
  });
});

describe('Groq first, Workers AI fallback', () => {
  it('uses Groq with the right models and no reasoning output', async () => {
    const res = await handle(post('/describe-image', { imageBase64: IMG, context: 'Candle shop' }), env);
    expect(await res.json()).toEqual({ text: 'A lit pillar candle', decorative: false, backend: 'groq' });
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe(GROQ_URL);
    const sent = JSON.parse(String((init as RequestInit).body));
    expect(sent.model).toBe(GROQ_VISION);
    expect(sent.reasoning_effort).toBe('none');
    expect(JSON.stringify(sent.messages)).toContain('data:image/jpeg;base64,');
    expect((init as RequestInit).headers).toMatchObject({ authorization: 'Bearer test-key' });

    fetchMock.mockResolvedValueOnce(groqReply('Open cart'));
    const named = await handle(post('/name-element', { html: '<button class="icon-cart"></button>' }), env);
    expect(await named.json()).toEqual({ name: 'Open cart', backend: 'groq' });
    const textBody = JSON.parse(String((fetchMock.mock.calls[1]![1] as RequestInit).body));
    expect(textBody.model).toBe(GROQ_TEXT);
    expect(textBody.include_reasoning).toBe(false);
  });

  it.each([429, 500, 503, 401])('falls back to Workers AI when Groq returns %i', async (status) => {
    fetchMock.mockResolvedValue(groqReply('', status));
    aiRun.mockResolvedValue({ response: 'Open cart' });
    const res = await handle(post('/name-element', { html: '<button></button>' }), env);
    expect(await res.json()).toEqual({ name: 'Open cart', backend: 'workers-ai' });
    expect(aiRun.mock.calls[0]![0]).toBe(CF_TEXT);
  });

  it('falls back when there is no Groq key, without calling Groq', async () => {
    delete env.GROQ_API_KEY;
    aiRun.mockResolvedValue({ response: 'Six lit candles on a dark table' });
    const res = await handle(post('/describe-image', { imageBase64: IMG }), env);
    expect(await res.json()).toMatchObject({ backend: 'workers-ai', text: 'Six lit candles on a dark table' });
    expect(fetchMock).not.toHaveBeenCalled();
    const [model, input] = aiRun.mock.calls[0]!;
    expect(model).toBe(CF_VISION);
    expect(Array.isArray((input as { image: unknown }).image)).toBe(true);
  });

  it('falls back when Groq gives a generic answer', async () => {
    fetchMock.mockResolvedValue(groqReply('Button'));
    aiRun.mockResolvedValue({ response: 'Add to wishlist' });
    const res = await handle(post('/name-element', { html: '<button></button>' }), env);
    expect(await res.json()).toEqual({ name: 'Add to wishlist', backend: 'workers-ai' });
  });

  it('accepts the Meta licence once and retries', async () => {
    delete env.GROQ_API_KEY;
    aiRun
      .mockRejectedValueOnce(new Error('5016: Prior to using this model, you must submit the prompt: agree'))
      .mockResolvedValueOnce({ response: 'Thank you for agreeing' })
      .mockResolvedValueOnce({ response: 'A crystal orb on a stand' });
    const res = await handle(post('/describe-image', { imageBase64: IMG }), env);
    expect(await res.json()).toMatchObject({ text: 'A crystal orb on a stand' });
    expect(aiRun.mock.calls[1]![1]).toEqual({ prompt: 'agree' });
  });

  it('maps DECORATIVE to decorative: true', async () => {
    fetchMock.mockResolvedValue(groqReply('DECORATIVE'));
    const res = await handle(post('/describe-image', { imageBase64: IMG }), env);
    expect(await res.json()).toEqual({ text: '', decorative: true, backend: 'groq' });
  });

  it('returns 429 when both backends fail, so the client uses its heuristic', async () => {
    fetchMock.mockResolvedValue(groqReply('', 503));
    aiRun.mockRejectedValue(new Error('neurons exhausted'));
    const res = await handle(post('/name-element', { html: '<button></button>' }), env);
    expect(res.status).toBe(429);
  });
});

describe('daily cap', () => {
  it('counts calls per UTC day and returns 429 past the cap', async () => {
    const day = new Date('2026-12-01T10:00:00Z');
    for (let i = 0; i < 5; i++) {
      expect((await handle(post('/name-element', { html: '<button></button>' }), env, day)).status).toBe(200);
    }
    const over = await handle(post('/name-element', { html: '<button></button>' }), env, day);
    expect(over.status).toBe(429);
    expect(fetchMock).toHaveBeenCalledTimes(5);

    const nextDay = new Date('2026-12-02T00:00:01Z');
    expect((await handle(post('/name-element', { html: '<button></button>' }), env, nextDay)).status).toBe(200);
  });

  it('does not count invalid requests', async () => {
    await handle(post('/name-element', { html: '' }), env);
    expect((env.RATE_LIMIT as ReturnType<typeof memoryKv>).data.size).toBe(0);
  });
});
