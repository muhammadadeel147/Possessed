/**
 * On-device provider — Chrome's built-in Prompt API (LanguageModel, Gemini Nano).
 *
 * - Feature-detected at runtime; never throws when LanguageModel is missing.
 * - Used only when availability() is 'available'. downloadModel() covers 'downloadable'.
 * - One base session per task; clone() per request; 20 s timeout; destroy after 60 s idle.
 */

import type { AiAnswer, AiProvider, ElementRequest, ImageRequest } from '../types';
import { altTextPrompt, nameElementPrompt } from '../prompts';

export type Availability = 'available' | 'downloadable' | 'downloading' | 'unavailable';

/** The subset of the Prompt API we use. */
export interface LanguageModelSession {
  prompt(input: unknown, options?: { signal?: AbortSignal }): Promise<string>;
  clone(options?: { signal?: AbortSignal }): Promise<LanguageModelSession>;
  destroy(): void;
}

export interface LanguageModelApi {
  availability(options?: unknown): Promise<string>;
  create(options?: unknown): Promise<LanguageModelSession>;
}

type Task = 'image' | 'name';

const SYSTEM = 'You help make websites accessible. Answer with only the requested text.';

function optionsFor(task: Task): Record<string, unknown> {
  return {
    expectedInputs: task === 'image' ? [{ type: 'text' }, { type: 'image' }] : [{ type: 'text' }],
    expectedOutputs: [{ type: 'text', languages: ['en'] }],
  };
}

function globalApi(): LanguageModelApi | null {
  const g = globalThis as unknown as { LanguageModel?: LanguageModelApi };
  return g.LanguageModel ?? null;
}

function normaliseAvailability(v: string): Availability {
  return v === 'available' || v === 'downloadable' || v === 'downloading' ? v : 'unavailable';
}

export interface OnDeviceOptions {
  /** Injected for tests. Defaults to globalThis.LanguageModel. */
  api?: LanguageModelApi | null;
  timeoutMs?: number;
  idleMs?: number;
}

export class OnDeviceProvider implements AiProvider {
  readonly id = 'on-device' as const;
  private readonly api: LanguageModelApi | null;
  private readonly timeoutMs: number;
  private readonly idleMs: number;
  private readonly bases = new Map<Task, Promise<LanguageModelSession>>();
  private idleTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(options: OnDeviceOptions = {}) {
    this.api = options.api === undefined ? globalApi() : options.api;
    this.timeoutMs = options.timeoutMs ?? 20_000;
    this.idleMs = options.idleMs ?? 60_000;
  }

  async availability(task: Task = 'image'): Promise<Availability> {
    if (!this.api) return 'unavailable';
    try {
      return normaliseAvailability(await this.api.availability(optionsFor(task)));
    } catch {
      return 'unavailable';
    }
  }

  async available(): Promise<boolean> {
    return (await this.availability('name')) === 'available';
  }

  /** Download the model, reporting progress in [0, 1]. Resolves false if not possible. */
  async downloadModel(onProgress: (fraction: number) => void): Promise<boolean> {
    if (!this.api) return false;
    try {
      const session = await this.api.create({
        ...optionsFor('image'),
        monitor(m: EventTarget) {
          m.addEventListener('downloadprogress', (e) => {
            const loaded = (e as unknown as { loaded?: number }).loaded;
            if (typeof loaded === 'number') onProgress(loaded);
          });
        },
      });
      session.destroy();
      return true;
    } catch {
      return false;
    }
  }

  async describeImage(req: ImageRequest): Promise<AiAnswer | null> {
    if ((await this.availability('image')) !== 'available') return null;
    const image = await req.getImage();
    if (!image) return null;
    const text = await this.run('image', [
      {
        role: 'user',
        content: [
          { type: 'text', value: altTextPrompt(req.context, req.inLinkOrButton) },
          { type: 'image', value: image.blob },
        ],
      },
    ]);
    return text === null ? null : { text, source: 'on-device' };
  }

  async nameElement(req: ElementRequest): Promise<AiAnswer | null> {
    if ((await this.availability('name')) !== 'available') return null;
    const text = await this.run('name', nameElementPrompt(req.html, req.context));
    return text === null ? null : { text, source: 'on-device' };
  }

  destroy(): void {
    if (this.idleTimer) clearTimeout(this.idleTimer);
    this.idleTimer = null;
    for (const s of this.bases.values()) void s.then((x) => x.destroy()).catch(() => {});
    this.bases.clear();
  }

  private base(task: Task): Promise<LanguageModelSession> {
    let s = this.bases.get(task);
    if (!s) {
      s = this.api!.create({
        ...optionsFor(task),
        initialPrompts: [{ role: 'system', content: SYSTEM }],
      });
      // A failed create must not be cached.
      s.catch(() => this.bases.delete(task));
      this.bases.set(task, s);
    }
    return s;
  }

  private touch(): void {
    if (this.idleTimer) clearTimeout(this.idleTimer);
    this.idleTimer = setTimeout(() => this.destroy(), this.idleMs);
  }

  private async run(task: Task, input: unknown): Promise<string | null> {
    if (!this.api) return null;
    const ac = new AbortController();
    let timer: ReturnType<typeof setTimeout> | null = null;
    const timeout = new Promise<null>((resolve) => {
      timer = setTimeout(() => {
        ac.abort();
        resolve(null);
      }, this.timeoutMs);
    });
    let session: LanguageModelSession | null = null;
    try {
      this.touch();
      const work = (async () => {
        session = await (await this.base(task)).clone({ signal: ac.signal });
        return await session.prompt(input, { signal: ac.signal });
      })();
      return await Promise.race([work, timeout]);
    } catch {
      return null;
    } finally {
      if (timer) clearTimeout(timer);
      const s = session as LanguageModelSession | null;
      s?.destroy();
    }
  }
}
