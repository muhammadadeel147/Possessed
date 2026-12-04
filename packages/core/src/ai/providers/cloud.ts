/**
 * Cloud provider — calls the /api server function, which proxies to Groq.
 * 15 s timeout. A 429 marks the provider exhausted for 10 minutes.
 */

import type { AiAnswer, AiProvider, ElementRequest, ImageRequest } from '../types';

export interface CloudOptions {
  /** API base URL: '/api' in the web app, or https://<project>.vercel.app/api from the extension. */
  endpoint: string;
  fetch?: typeof fetch;
  timeoutMs?: number;
  now?: () => number;
}

const EXHAUSTED_MS = 10 * 60 * 1000;

export class CloudProvider implements AiProvider {
  readonly id = 'cloud' as const;
  private readonly endpoint: string;
  private readonly fetchFn: typeof fetch;
  private readonly timeoutMs: number;
  private readonly now: () => number;
  private exhaustedUntil = 0;

  constructor(options: CloudOptions) {
    this.endpoint = options.endpoint.replace(/\/+$/, '');
    this.fetchFn = options.fetch ?? ((i, init) => fetch(i, init));
    this.timeoutMs = options.timeoutMs ?? 15_000;
    this.now = options.now ?? (() => Date.now());
  }

  get exhausted(): boolean {
    return this.now() < this.exhaustedUntil;
  }

  async available(): Promise<boolean> {
    return this.endpoint.length > 0 && !this.exhausted;
  }

  async describeImage(req: ImageRequest): Promise<AiAnswer | null> {
    if (!(await this.available())) return null;
    const image = await req.getImage();
    if (!image) return null;
    const body = await this.post('/describe-image', {
      imageBase64: image.base64,
      context: req.context.slice(0, 600),
    });
    if (!body || typeof body.text !== 'string') return null;
    return { text: body.text, decorative: body.decorative === true, source: 'cloud' };
  }

  async nameElement(req: ElementRequest): Promise<AiAnswer | null> {
    if (!(await this.available())) return null;
    const body = await this.post('/name-element', {
      html: req.html.slice(0, 1500),
      context: req.context.slice(0, 600),
    });
    if (!body || typeof body.name !== 'string') return null;
    return { text: body.name, source: 'cloud' };
  }

  private async post(path: string, payload: unknown): Promise<Record<string, unknown> | null> {
    const ac = new AbortController();
    const timer = setTimeout(() => ac.abort(), this.timeoutMs);
    try {
      const res = await this.fetchFn(this.endpoint + path, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(payload),
        signal: ac.signal,
      });
      if (res.status === 429) {
        this.exhaustedUntil = this.now() + EXHAUSTED_MS;
        return null;
      }
      if (!res.ok) return null;
      const json: unknown = await res.json();
      return json && typeof json === 'object' ? (json as Record<string, unknown>) : null;
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  }
}
