import { describe, it, expect, vi } from 'vitest';
import { routeMessage, MAX_FETCH_BYTES } from './router';
import { classifyInjectionError, isToContent, unsupportedReason } from '../shared/messages';

const ok = (body: BodyInit, type: string, extra: Record<string, string> = {}) =>
  new Response(body, { status: 200, headers: { 'content-type': type, ...extra } });

describe('routeMessage', () => {
  it('ignores messages that are not fetch requests', async () => {
    const fetch = vi.fn();
    for (const m of [null, 'x', { kind: 'possessed-ping' }, { kind: 'possessed-fetch' }, { kind: 'possessed-fetch', url: 'x', as: 'text' }]) {
      expect(await routeMessage(m, { fetch })).toBeUndefined();
    }
    expect(fetch).not.toHaveBeenCalled();
  });

  it('fetches images as base64 without sending cookies', async () => {
    const fetch = vi.fn(async (_url: RequestInfo | URL, _init?: RequestInit) => ok(new Uint8Array([1, 2, 3]), 'image/png'));
    const reply = await routeMessage({ kind: 'possessed-fetch', url: 'https://img.test/a.png', as: 'bytes' }, { fetch });
    expect(reply).toEqual({ ok: true, status: 200, contentType: 'image/png', base64: 'AQID' });
    expect(fetch.mock.calls[0]![1]).toMatchObject({ method: 'GET', credentials: 'omit' });
  });

  it('posts JSON for the cloud API and returns parsed JSON (also for error statuses)', async () => {
    const fetch = vi.fn(async (_url: RequestInfo | URL, _init?: RequestInit) =>
      new Response('{"error":"Daily cap reached"}', { status: 429, headers: { 'content-type': 'application/json' } }));
    const reply = await routeMessage(
      { kind: 'possessed-fetch', url: 'https://x.vercel.app/api/name-element', as: 'json', method: 'POST', body: '{"html":"<b></b>"}', headers: { 'content-type': 'application/json' } },
      { fetch },
    );
    expect(reply).toEqual({ ok: true, status: 429, contentType: 'application/json', json: { error: 'Daily cap reached' } });
    expect(fetch.mock.calls[0]![1]).toMatchObject({ method: 'POST', body: '{"html":"<b></b>"}' });
  });

  it('refuses non-http URLs and bad URLs', async () => {
    const fetch = vi.fn();
    for (const url of ['file:///etc/passwd', 'chrome://settings', 'javascript:alert(1)', 'not a url']) {
      const reply = await routeMessage({ kind: 'possessed-fetch', url, as: 'bytes' }, { fetch });
      expect(reply?.ok).toBe(false);
    }
    expect(fetch).not.toHaveBeenCalled();
  });

  it('refuses responses over the size cap', async () => {
    const fetch = vi.fn(async () => ok('x', 'image/png', { 'content-length': String(MAX_FETCH_BYTES + 1) }));
    expect(await routeMessage({ kind: 'possessed-fetch', url: 'https://a.test/big.png', as: 'bytes' }, { fetch }))
      .toEqual({ ok: false, error: 'Response too large' });
  });

  it('turns network errors (CORS, offline) into a reply instead of throwing', async () => {
    const fetch = vi.fn(async () => { throw new TypeError('Failed to fetch'); });
    expect(await routeMessage({ kind: 'possessed-fetch', url: 'https://a.test/x.png', as: 'bytes' }, { fetch }))
      .toEqual({ ok: false, error: 'Failed to fetch' });
  });
});

describe('page and message helpers', () => {
  it('knows which pages cannot be possessed', () => {
    expect(unsupportedReason('chrome://extensions')).toBe("Chrome pages can't be possessed.");
    expect(unsupportedReason('https://chromewebstore.google.com/detail/x')).toMatch(/Web Store/);
    expect(unsupportedReason('chrome-extension://abc/sidepanel.html')).toMatch(/Extension pages/);
    expect(unsupportedReason('file:///C:/a.html')).toMatch(/file URLs/);
    expect(unsupportedReason('https://example.com')).toBeNull();
    expect(unsupportedReason(undefined)).toBeNull();
  });

  it('classifies injection errors', () => {
    expect(classifyInjectionError('Cannot access a chrome:// URL')).toBe('unsupported');
    expect(classifyInjectionError('The extensions gallery cannot be scripted.')).toBe('unsupported');
    expect(classifyInjectionError('Cannot access contents of the page. Extension manifest must request permission to access the respective host.')).toBe('needs-access');
    expect(classifyInjectionError('Frame with ID 0 was removed.')).toBe('error');
  });

  it('validates content-script messages', () => {
    expect(isToContent({ kind: 'possessed-ping' })).toBe(true);
    expect(isToContent({ kind: 'possessed-command', command: { name: 'audit' } })).toBe(true);
    expect(isToContent({ kind: 'possessed-command' })).toBe(false);
    expect(isToContent({ kind: 'other' })).toBe(false);
  });
});
