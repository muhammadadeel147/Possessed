/**
 * Prebaked provider — reviewed answers keyed by data-hh-id. Lets the Haunted
 * Hollow demo work with zero AI and no network beyond loading one JSON file.
 *
 * Keys: "<hhId>" or "<hhId>|<image filename>" (for one id reused across pages,
 * e.g. the product detail image).
 */

import type { AiAnswer, AiProvider, ElementRequest, ImageRequest } from '../types';

export interface PrebakedEntry {
  kind: 'image' | 'name';
  text: string;
  decorative?: boolean;
}

export type PrebakedMap = Record<string, PrebakedEntry>;

function filename(src: string): string {
  try {
    return decodeURIComponent(new URL(src, 'https://x').pathname.split('/').pop() ?? '');
  } catch {
    return src;
  }
}

function isEntry(v: unknown): v is PrebakedEntry {
  return !!v && typeof v === 'object' && typeof (v as PrebakedEntry).text === 'string' &&
    ((v as PrebakedEntry).kind === 'image' || (v as PrebakedEntry).kind === 'name');
}

export class PrebakedProvider implements AiProvider {
  readonly id = 'prebaked' as const;
  private _map: Promise<PrebakedMap> | null = null;

  constructor(private readonly load: () => Promise<unknown>) {}

  static fromUrl(url: string, fetchFn: typeof fetch = (i, init) => fetch(i, init)): PrebakedProvider {
    return new PrebakedProvider(async () => {
      const res = await fetchFn(url);
      return res.ok ? res.json() : {};
    });
  }

  static fromMap(map: PrebakedMap): PrebakedProvider {
    return new PrebakedProvider(async () => map);
  }

  private map(): Promise<PrebakedMap> {
    if (!this._map) {
      this._map = this.load()
        .then((raw) => {
          const out: PrebakedMap = {};
          if (raw && typeof raw === 'object') {
            for (const [k, v] of Object.entries(raw)) if (isEntry(v)) out[k] = v;
          }
          return out;
        })
        .catch(() => ({}));
    }
    return this._map;
  }

  async available(): Promise<boolean> {
    return Object.keys(await this.map()).length > 0;
  }

  async describeImage(req: ImageRequest): Promise<AiAnswer | null> {
    if (!req.hhId) return null;
    const map = await this.map();
    const entry = map[`${req.hhId}|${filename(req.src)}`] ?? map[req.hhId];
    if (!entry || entry.kind !== 'image') return null;
    return { text: entry.text, decorative: entry.decorative === true, source: 'prebaked' };
  }

  async nameElement(req: ElementRequest): Promise<AiAnswer | null> {
    if (!req.hhId) return null;
    const entry = (await this.map())[req.hhId];
    if (!entry || entry.kind !== 'name') return null;
    return { text: entry.text, source: 'prebaked' };
  }
}
