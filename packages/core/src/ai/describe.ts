/**
 * describe.ts — TieredAi: cache → prebaked → on-device → cloud → heuristic.
 *
 * - Every answer goes through postProcess; empty or generic answers fall through.
 * - Provider errors fall through, never propagate.
 * - The heuristic tier is always on, so an answer is always returned.
 */

import type { AiAnswer, AiProvider, AiSource, ElementRequest, ImageRequest } from './types';
import type { CachePort } from './cache';
import { MemoryCache } from './cache';
import { postProcess } from './prompts';
import { sha256Hex } from './hash';
import {
  HeuristicProvider, FALLBACK_BUTTON, FALLBACK_CONTROL, FALLBACK_IMAGE, FALLBACK_LINK,
} from './providers/heuristic';

export interface TieredAnswer {
  text: string;
  decorative: boolean;
  source: AiSource;
  cached: boolean;
}

export interface TieredAiOptions {
  /** Ordered non-heuristic tiers, e.g. [prebaked, onDevice, cloud]. */
  providers: AiProvider[];
  cache?: CachePort;
  /** Tiers to skip (e.g. 'cloud' when the user opted out). The heuristic cannot be disabled. */
  disabled?: Iterable<AiSource>;
}

export class TieredAi {
  private readonly providers: AiProvider[];
  private readonly cache: CachePort;
  private readonly disabled: Set<AiSource>;
  private readonly heuristic = new HeuristicProvider();

  constructor(options: TieredAiOptions) {
    this.providers = options.providers.filter((p) => p.id !== 'heuristic');
    this.cache = options.cache ?? new MemoryCache();
    this.disabled = new Set(options.disabled ?? []);
    this.disabled.delete('heuristic');
  }

  setDisabled(source: AiSource, disabled: boolean): void {
    if (source === 'heuristic') return;
    if (disabled) this.disabled.add(source);
    else this.disabled.delete(source);
  }

  async describeImage(req: ImageRequest): Promise<TieredAnswer> {
    const key = 'img:' + (await sha256Hex(`${req.src}\n${req.hhId ?? ''}\n${req.context}`));
    return this.resolve(
      key,
      'alt',
      (p) => p.describeImage(req),
      () => this.heuristic.confidentImage(req),
      () => this.heuristic.describeImage(req),
      FALLBACK_IMAGE,
    );
  }

  async nameElement(req: ElementRequest): Promise<TieredAnswer> {
    const html = req.html.replace(/\s+/g, ' ').trim();
    const key = 'el:' + (await sha256Hex(`${html}\n${req.hhId ?? ''}\n${req.context}`));
    const fallback =
      req.role === 'link' ? FALLBACK_LINK : req.role === 'control' ? FALLBACK_CONTROL : FALLBACK_BUTTON;
    return this.resolve(
      key,
      'name',
      (p) => p.nameElement(req),
      () => this.heuristic.confidentName(req),
      () => this.heuristic.nameElement(req),
      fallback,
    );
  }

  private async resolve(
    key: string,
    kind: 'alt' | 'name',
    ask: (p: AiProvider) => Promise<AiAnswer | null>,
    confident: () => AiAnswer | null,
    askHeuristic: () => Promise<AiAnswer>,
    fallback: string,
  ): Promise<TieredAnswer> {
    try {
      const hit = await this.cache.get(key);
      if (hit) return { text: hit.text, decorative: hit.decorative === true, source: hit.source, cached: true };
    } catch {
      // cache failures are not fatal
    }

    let confidentChecked = false;
    for (const provider of this.providers) {
      if (this.disabled.has(provider.id)) continue;

      // Reviewed prebaked answers come first. Before any AI tier, take a
      // confident heuristic answer: it is cheaper and, in testing, more accurate.
      if (provider.id !== 'prebaked' && !confidentChecked) {
        confidentChecked = true;
        const sure = this.clean(confident(), kind);
        if (sure) return { ...sure, source: 'heuristic', cached: false };
      }

      try {
        if (!(await provider.available())) continue;
        const answer = await ask(provider);
        const clean = this.clean(answer, kind);
        if (!clean) continue;
        const result: TieredAnswer = { ...clean, source: provider.id, cached: false };
        await this.cache.set(key, { text: result.text, decorative: result.decorative, source: result.source }).catch(() => {});
        return result;
      } catch {
        // fall through to the next tier
      }
    }

    let fromHeuristic: { text: string; decorative: boolean } | null = null;
    try {
      fromHeuristic = this.clean(await askHeuristic(), kind);
    } catch {
      fromHeuristic = null;
    }
    // Heuristic answers are not cached: a later run may reach a better tier.
    return { ...(fromHeuristic ?? { text: fallback, decorative: false }), source: 'heuristic', cached: false };
  }

  private clean(answer: AiAnswer | null, kind: 'alt' | 'name'): { text: string; decorative: boolean } | null {
    if (!answer) return null;
    if (kind === 'alt' && answer.decorative === true) return { text: '', decorative: true };
    return postProcess(answer.text, kind);
  }
}
