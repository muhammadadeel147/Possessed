/**
 * Bridges used by the content script:
 * - fetches that go through the service worker (extension origin, host permissions)
 * - an on-device AI provider that asks the side panel, where Chrome exposes
 *   LanguageModel and the user can grant the model download
 */

import type { AiAnswer, AiProvider, ElementRequest, ImageRequest } from '@possessed/core';
import type { RpcEndpoint } from '@possessed/console';
import type { FetchReply, FetchRequest } from '../shared/messages';

function base64ToBytes(b64: string): Uint8Array<ArrayBuffer> {
  const bin = atob(b64);
  const out = new Uint8Array(new ArrayBuffer(bin.length));
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function askWorker(req: FetchRequest): Promise<FetchReply> {
  try {
    const reply = (await chrome.runtime.sendMessage(req)) as FetchReply | undefined;
    return reply ?? { ok: false, error: 'No reply from the service worker' };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}

function rejectOnAbort(signal: AbortSignal | null | undefined): Promise<never> {
  return new Promise((_, reject) => {
    if (!signal) return;
    if (signal.aborted) reject(new DOMException('Aborted', 'AbortError'));
    signal.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')), { once: true });
  });
}

/** A fetch() for JSON APIs (the cloud tier), sent from the extension's origin. */
export const workerJsonFetch: typeof fetch = async (input, init) => {
  const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
  const headers: Record<string, string> = {};
  new Headers(init?.headers).forEach((v, k) => { headers[k] = v; });
  const reply = await Promise.race([
    askWorker({
      kind: 'possessed-fetch',
      url,
      as: 'json',
      method: init?.method === 'POST' ? 'POST' : 'GET',
      headers,
      ...(typeof init?.body === 'string' ? { body: init.body } : {}),
    }),
    rejectOnAbort(init?.signal),
  ]);
  if (!reply.ok) throw new TypeError(reply.error);
  return new Response(JSON.stringify(reply.json), {
    status: reply.status,
    headers: { 'content-type': 'application/json' },
  });
};

/**
 * A fetch() for images. Same-origin images are fetched directly; others go
 * through the worker, which can read them only if the user granted image access.
 */
export const imageFetch: typeof fetch = async (input, init) => {
  const url = new URL(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url, location.href);
  if (url.origin === location.origin || url.protocol === 'data:' || url.protocol === 'blob:') {
    return fetch(url.href, init);
  }
  const reply = await askWorker({ kind: 'possessed-fetch', url: url.href, as: 'bytes' });
  if (!reply.ok || reply.base64 === undefined) throw new TypeError(reply.ok ? 'Empty response' : reply.error);
  const bytes = base64ToBytes(reply.base64);
  return new Response(new Blob([bytes], { type: reply.contentType }), { status: reply.status });
};

type PlainImageRequest = Omit<ImageRequest, 'getImage'> & { imageBase64: string };

/** On-device AI that runs in the side panel. Unavailable when the panel is closed. */
export class PanelOnDeviceProvider implements AiProvider {
  readonly id = 'on-device' as const;
  constructor(private readonly rpc: () => RpcEndpoint | null) {}

  async available(): Promise<boolean> {
    const r = this.rpc();
    if (!r) return false;
    try {
      return (await r.request<boolean>('ai.available', undefined, 3000)) === true;
    } catch {
      return false;
    }
  }

  async describeImage(req: ImageRequest): Promise<AiAnswer | null> {
    const r = this.rpc();
    if (!r) return null;
    const image = await req.getImage();
    if (!image) return null;
    // Functions cannot cross a port: send the image itself.
    const payload = { ...req, getImage: undefined, imageBase64: image.base64 } as unknown as PlainImageRequest;
    return r.request<AiAnswer | null>('ai.describeImage', payload, 25_000).catch(() => null);
  }

  async nameElement(req: ElementRequest): Promise<AiAnswer | null> {
    const r = this.rpc();
    if (!r) return null;
    return r.request<AiAnswer | null>('ai.nameElement', req, 25_000).catch(() => null);
  }
}

export type { PlainImageRequest };
