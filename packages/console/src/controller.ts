/**
 * controller.ts — SeanceController, the page side of the Séance Console.
 *
 * Owns one Possession on a document and turns console commands into spirit,
 * audit and exorcism calls. Publishes a plain-data SeanceState so the UI can
 * live in the same page (web /seance) or behind a port (extension side panel).
 * No React and no chrome.* here.
 */

import {
  createDefaultFixerRegistry,
  createPossession,
  Drain,
  Fog,
  intensitiesFromAudit,
  levelSentence,
  MemoryCache,
  Scramble,
  spiritsForRule,
  TieredAi,
  Tremor,
  Tunnel,
  Void,
  BrowserSpeech,
  banishedMessage,
} from '@possessed/core';
import type {
  AiProvider,
  AuditResult,
  CachePort,
  DrainMode,
  ExorcismSummary,
  Grimoire,
  Possession,
  PreparedImage,
  Ritual,
  SpeechPort,
  SpiritId,
} from '@possessed/core';
import { PACING_MS } from './types';
import type { Command, ExorcismState, FeedItem, SeanceState, Settings, SpiritState } from './types';

export const SPIRIT_ORDER: SpiritId[] = ['fog', 'drain', 'tunnel', 'scramble', 'tremor', 'void'];

/** Used when a spirit has no related violations but the user still wants to feel it. */
export const FALLBACK_INTENSITY = 0.35;

const FEED_MAX = 50;

const SPIRIT_META: Record<SpiritId, { name: string; condition: string; note: string }> = (() => {
  const meta = {} as Record<SpiritId, { name: string; condition: string; note: string }>;
  for (const s of [new Fog(), new Drain(), new Tunnel(), new Scramble(), new Tremor(), new Void()]) {
    meta[s.id] = { name: s.name, condition: s.condition, note: s.note };
  }
  return meta;
})();

export interface ControllerOptions {
  doc: Document;
  settings: Settings;
  /** AI tiers before the always-on heuristic, rebuilt for every exorcism. */
  providers?: (settings: Settings) => AiProvider[];
  /** Image preparation for AI tiers that need pixels (on-device, cloud). */
  prepareImage?: (src: string) => Promise<PreparedImage | null>;
  cache?: CachePort;
  speech?: SpeechPort;
}

function violationCounts(audit: AuditResult | null): Record<SpiritId, number> {
  const counts = Object.fromEntries(SPIRIT_ORDER.map((id) => [id, 0])) as Record<SpiritId, number>;
  for (const v of audit?.violations ?? []) {
    if (v.lesserHaunting) continue;
    for (const id of spiritsForRule(v.id)) counts[id] += v.nodes.length;
  }
  return counts;
}

export class SeanceController {
  private readonly doc: Document;
  private settings: Settings;
  private readonly opts: ControllerOptions;
  private readonly speech: SpeechPort;
  private readonly cache: CachePort;
  private possession: Possession | null = null;
  private readonly spiritAc = new Map<SpiritId, AbortController>();
  private readonly auto = new Map<SpiritId, boolean>();
  private readonly pending = new Map<SpiritId, number>();
  private drainMode: DrainMode = 'protanopia';
  private level: number | null = null;
  private auditing: Promise<number> | null = null;
  private exorcism: ExorcismState | null = null;
  private ritual: Ritual | null = null;
  private feed: FeedItem[] = [];
  private feedSeq = 0;
  private grimoire: Grimoire | null = null;
  private announcement = { seq: 0, text: '' };
  private error: string | null = null;
  private readonly listeners = new Set<(s: SeanceState) => void>();
  private emitQueued = false;
  private destroyed = false;

  constructor(options: ControllerOptions) {
    this.opts = options;
    this.doc = options.doc;
    this.settings = options.settings;
    this.speech =
      options.speech ??
      new BrowserSpeech({
        rate: options.settings.voiceRate,
        ...(options.settings.voiceName ? { voiceName: options.settings.voiceName } : {}),
      });
    this.cache = options.cache ?? new MemoryCache();
  }

  // ── public API ───────────────────────────────────────────────────────────

  get state(): SeanceState {
    const possession = this.possession;
    const audit = possession?.lastAudit ?? null;
    const autoIntensity = audit ? intensitiesFromAudit(audit.violations) : null;
    const counts = violationCounts(audit);
    const loc = this.doc.location;

    const spirits: SpiritState[] = SPIRIT_ORDER.map((id) => {
      const active = possession?.spirits.get(id)?.active ?? false;
      const live = active ? possession?.spirits.intensityOf(id) : undefined;
      const fromAudit = autoIntensity?.[id];
      const intensity =
        live ?? this.pending.get(id) ?? (fromAudit !== undefined ? fromAudit || FALLBACK_INTENSITY : 0.5);
      return {
        id, ...SPIRIT_META[id], active,
        intensity: Math.round(intensity * 100) / 100,
        auto: this.auto.get(id) ?? (!this.pending.has(id) && !!fromAudit),
        violations: counts[id],
      };
    });

    return {
      page: { url: this.doc.URL, hostname: loc?.hostname ?? '', title: this.doc.title },
      level: this.level,
      audit: audit
        ? {
            at: new Date().toISOString(),
            violations: audit.violations.filter((v) => !v.lesserHaunting).reduce((n, v) => n + v.nodes.length, 0),
            rules: audit.violations.filter((v) => !v.lesserHaunting).length,
            durationMs: Math.round(audit.duration),
          }
        : null,
      auditing: this.auditing !== null,
      spirits,
      drainMode: this.drainMode,
      exorcism: this.exorcism,
      feed: this.feed,
      grimoire: this.grimoire,
      announcement: this.announcement,
      error: this.error,
    };
  }

  subscribe(cb: (s: SeanceState) => void): () => void {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }

  updateSettings(settings: Settings): void {
    this.settings = settings;
    if (this.possession) this.possession.motion.calmMode = settings.calmMode;
    if (this.speech instanceof BrowserSpeech) {
      this.speech.rate = settings.voiceRate;
      this.speech.voiceName = settings.voiceName || undefined;
    }
    this.emit();
  }

  async run(command: Command): Promise<unknown> {
    if (this.destroyed) throw new Error('The séance has ended.');
    this.error = null;
    try {
      switch (command.name) {
        case 'audit': return await this.audit();
        case 'spirit': return command.active ? await this.activate(command.id, command.intensity) : this.release(command.id);
        case 'intensity': return this.setIntensity(command.id, command.intensity);
        case 'drainMode': return this.setDrainMode(command.mode);
        case 'releaseAll': return this.releaseAll();
        case 'togglePossession': return await this.togglePossession();
        case 'enterVoid': return await this.activate('void');
        case 'exorcise': return await this.exorcise();
        case 'pause': return this.pause();
        case 'resume': return this.resume();
        case 'cancel': return this.ritual?.exorcism.cancel();
        case 'undo': return await this.undo();
        default: throw new Error(`Unknown command ${(command as { name: string }).name}`);
      }
    } catch (err) {
      this.error = err instanceof Error ? err.message : String(err);
      this.announce(`Something went wrong: ${this.error}`);
      throw err;
    } finally {
      this.emit();
    }
  }

  /** Release every spirit and remove Possessed's UI from the page. Fixes stay applied. */
  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    this.ritual?.exorcism.cancel();
    this.releaseAll();
    this.possession?.destroy();
    this.possession = null;
    this.listeners.clear();
  }

  // ── internals ────────────────────────────────────────────────────────────

  private emit(): void {
    if (this.emitQueued || this.destroyed) return;
    this.emitQueued = true;
    queueMicrotask(() => {
      this.emitQueued = false;
      if (this.destroyed) return;
      const s = this.state;
      for (const cb of this.listeners) {
        try {
          cb(s);
        } catch (err) {
          console.error('[possessed] state listener failed', err);
        }
      }
    });
  }

  private announce(text: string): void {
    this.announcement = { seq: this.announcement.seq + 1, text };
    this.emit();
  }

  private ensurePossession(): Possession {
    if (this.possession) return this.possession;
    const p = createPossession(this.doc, { calmMode: this.settings.calmMode, speech: this.speech });
    p.events.on('level:change', (e) => {
      this.level = e.level;
      this.emit();
    });
    p.events.on('spirit:intensity', () => this.emit());
    p.events.on('spirit:banished', (e) => {
      this.auto.delete(e.id);
      this.pending.delete(e.id);
      this.announce(banishedMessage(SPIRIT_META[e.id].name));
    });
    p.events.on('exorcism:start', (e) => {
      this.exorcism = { running: true, paused: false, done: 0, total: e.total, cancelled: false };
      this.emit();
    });
    p.events.on('exorcism:progress', (e) => {
      if (this.exorcism) this.exorcism = { ...this.exorcism, done: e.done, total: e.total };
      this.level = e.level;
      this.emit();
    });
    p.events.on('fix:done', (e) => {
      const r = e.record.result;
      const text = r.note?.split(/\.\s/)[0]?.replace(/\.$/, '') || `Fixed ${r.ruleId}`;
      this.feed = [
        { seq: ++this.feedSeq, ruleId: r.ruleId, impact: e.record.task.impact, source: r.source, needsReview: r.needsReview, text },
        ...this.feed,
      ].slice(0, FEED_MAX);
      this.announce(`Cleansed ${r.ruleId}. ${text}.`);
    });
    const theVoid = p.spirits.get('void') as Void | undefined;
    theVoid?.onExit(() => {
      this.spiritAc.get('void')?.abort();
      this.spiritAc.delete('void');
      this.announce('You left the Void.');
    });
    this.possession = p;
    return p;
  }

  private audit(): Promise<number> {
    if (this.auditing) return this.auditing;
    const p = this.ensurePossession();
    this.emit();
    this.auditing = (async () => {
      try {
        const level = await p.audit();
        this.level = level;
        const audit = p.lastAudit!;
        // Spirits the user left on "auto" follow the new audit.
        const next = intensitiesFromAudit(audit.violations);
        for (const id of SPIRIT_ORDER) {
          if (p.spirits.get(id)?.active && this.auto.get(id)) {
            p.spirits.setIntensity(id, next[id] || FALLBACK_INTENSITY);
          }
        }
        const wcag = audit.violations.filter((v) => !v.lesserHaunting);
        const nodes = wcag.reduce((n, v) => n + v.nodes.length, 0);
        this.announce(`${levelSentence(level)} ${nodes} violations across ${wcag.length} rules.`);
        return level;
      } finally {
        this.auditing = null;
        this.emit();
      }
    })();
    return this.auditing;
  }

  private async activate(id: SpiritId, intensity?: number): Promise<void> {
    const p = this.ensurePossession();
    let value = intensity ?? this.pending.get(id);
    let auto = false;
    if (value === undefined) {
      if (!p.lastAudit) await this.audit();
      const fromAudit = intensitiesFromAudit(p.lastAudit!.violations)[id];
      value = fromAudit || FALLBACK_INTENSITY;
      auto = fromAudit > 0;
    }
    this.auto.set(id, auto);
    this.pending.delete(id);

    if (id === 'drain') (p.spirits.get('drain') as Drain | undefined)?.setMode(this.drainMode);
    if (p.spirits.get(id)?.active) {
      p.spirits.setIntensity(id, value);
    } else {
      const ac = new AbortController();
      this.spiritAc.set(id, ac);
      p.spirits.possess(id, p.context(ac.signal), value);
    }
    this.announce(`${SPIRIT_META[id].name} is here, at ${Math.round(value * 100)}%.`);
  }

  private release(id: SpiritId): void {
    const p = this.possession;
    if (!p?.spirits.get(id)?.active) return;
    p.spirits.exorcise(id);
    this.spiritAc.get(id)?.abort();
    this.spiritAc.delete(id);
    this.announce(`${SPIRIT_META[id].name} released.`);
  }

  private releaseAll(): void {
    for (const id of SPIRIT_ORDER) this.release(id);
  }

  private setIntensity(id: SpiritId, intensity: number): void {
    const value = Math.min(1, Math.max(0, intensity));
    this.auto.set(id, false);
    const p = this.possession;
    if (p?.spirits.get(id)?.active) p.spirits.setIntensity(id, value);
    else this.pending.set(id, value);
    this.emit();
  }

  private setDrainMode(mode: DrainMode): void {
    this.drainMode = mode;
    const drain = this.possession?.spirits.get('drain') as Drain | undefined;
    if (drain?.active) drain.setMode(mode);
    this.emit();
  }

  private async togglePossession(): Promise<void> {
    const p = this.ensurePossession();
    if (SPIRIT_ORDER.some((id) => p.spirits.get(id)?.active)) {
      this.releaseAll();
      return;
    }
    if (!p.lastAudit) await this.audit();
    const next = intensitiesFromAudit(p.lastAudit!.violations);
    const summoned = SPIRIT_ORDER.filter((id) => id !== 'void' && next[id] > 0);
    for (const id of summoned) await this.activate(id);
    if (summoned.length === 0) this.announce('The audit found no barriers for the spirits to feed on.');
  }

  private async exorcise(): Promise<ExorcismSummary | undefined> {
    if (this.exorcism?.running) return undefined;
    const p = this.ensurePossession();
    if (!p.lastAudit) await this.audit();

    const ai = new TieredAi({
      providers: this.opts.providers?.(this.settings) ?? [],
      cache: this.cache,
      disabled: this.settings.cloud ? [] : ['cloud'],
    });
    const fixers = createDefaultFixerRegistry({
      ai: { ai, ...(this.opts.prepareImage ? { prepare: this.opts.prepareImage } : {}) },
    });
    this.grimoire = null;
    this.feed = [];
    this.ritual = p.ritual({ fixers, pacingMs: PACING_MS[this.settings.pacing], follow: this.settings.followRitual });
    this.exorcism = { running: true, paused: false, done: 0, total: 0, cancelled: false };
    this.announce('The exorcism begins.');

    try {
      const { summary, grimoire } = await this.ritual.run();
      this.level = summary.levelAfter;
      this.grimoire = grimoire;
      this.exorcism = { running: false, paused: false, done: summary.total, total: summary.total, cancelled: summary.cancelled };
      const stopped = summary.cancelled ? 'The exorcism was stopped. ' : '';
      this.announce(
        `${stopped}${levelSentence(summary.levelAfter)} ${summary.applied} fixes applied, ${grimoire.stats.needsReview} need human review.`,
      );
      return summary;
    } catch (err) {
      this.exorcism = this.exorcism ? { ...this.exorcism, running: false } : null;
      throw err;
    }
  }

  private pause(): void {
    if (!this.exorcism?.running || !this.ritual) return;
    this.ritual.exorcism.pause();
    this.exorcism = { ...this.exorcism, paused: true };
    this.announce('The exorcism is paused.');
  }

  private resume(): void {
    if (!this.exorcism?.running || !this.ritual) return;
    this.ritual.exorcism.resume();
    this.exorcism = { ...this.exorcism, paused: false };
    this.announce('The exorcism resumes.');
  }

  private async undo(): Promise<number | null> {
    if (!this.ritual) return null;
    const level = await this.ritual.undoAll();
    this.level = level;
    this.ritual = null;
    this.grimoire = null;
    this.exorcism = null;
    this.feed = [];
    this.announce(`Every fix undone. ${levelSentence(level)}`);
    return level;
  }
}
