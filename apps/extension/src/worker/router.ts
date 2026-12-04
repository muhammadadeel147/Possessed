/**
 * Service worker message router, kept free of chrome.* so it can be unit tested.
 * The only job routed here is fetching on behalf of the content script:
 * images for AI (needs the optional host permission) and the cloud API (CORS
 * allows chrome-extension:// origins).
 */

import { isFetchRequest } from '../shared/messages';
import type { FetchReply } from '../shared/messages';

export const MAX_FETCH_BYTES = 8 * 1024 * 1024;
const FETCH_TIMEOUT_MS = 20_000;

export interface RouterDeps {
  fetch: typeof fetch;
}

function toBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary);
}

/** Returns a reply, or undefined for messages this router does not handle. */
export async function routeMessage(message: unknown, deps: RouterDeps): Promise<FetchReply | undefined> {
  if (!isFetchRequest(message)) return undefined;

  let url: URL;
  try {
    url = new URL(message.url);
  } catch {
    return { ok: false, error: 'Invalid URL' };
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') {
    return { ok: false, error: 'Only http and https URLs can be fetched' };
  }

  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await deps.fetch(url.href, {
      method: message.method ?? 'GET',
      ...(message.headers ? { headers: message.headers } : {}),
      ...(message.body !== undefined ? { body: message.body } : {}),
      credentials: 'omit',
      signal: ac.signal,
    });
    const contentType = res.headers.get('content-type') ?? '';
    if (message.as === 'json') {
      let json: unknown = null;
      try {
        json = await res.json();
      } catch {
        json = null;
      }
      return { ok: true, status: res.status, contentType, json };
    }
    const declared = Number(res.headers.get('content-length') ?? '0');
    if (declared > MAX_FETCH_BYTES) return { ok: false, error: 'Response too large' };
    const bytes = new Uint8Array(await res.arrayBuffer());
    if (bytes.length > MAX_FETCH_BYTES) return { ok: false, error: 'Response too large' };
    return { ok: true, status: res.status, contentType, base64: toBase64(bytes) };
  } catch (err) {
    return { ok: false, error: ac.signal.aborted ? 'Timed out' : err instanceof Error ? err.message : String(err) };
  } finally {
    clearTimeout(timer);
  }
}
