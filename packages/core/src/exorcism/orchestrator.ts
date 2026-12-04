/**
 * orchestrator.ts — the Exorcism ritual.
 *
 * - Plans fixes from an audit: critical → serious → moderate → minor, and within
 *   one impact, Void-related rules first (the payoff is audible), images before links.
 * - Runs them one at a time with a pacing delay, emitting events for the UI.
 * - Re-audits after every batch so the Possession Level falls and active
 *   spirits weaken live; a spirit whose related violations are all gone is banished.
 * - Supports pause, resume, cancel and undoAll (reverse order).
 *
 * DOM effects (scrolling, the cleansing wisp) and spirit banishing go through
 * ports so the orchestrator is testable without a browser.
 */

import type { AuditResult, Violation } from '../audit/axe';
import { runAudit } from '../audit/axe';
import { possessionLevel } from '../audit/score';
import { intensitiesFromAudit, spiritsForRule } from '../audit/spirit-coupling';
import type { FixerRegistry } from '../fixers/registry';
import type { FixResult } from '../fixers/types';
import { findFakeButtons } from '../fixers/fake-button';
import type { SpiritRegistry } from '../spirits/registry';
import type { SpiritId } from '../spirits/types';
import type { EventBus } from './events';

export type Impact = Violation['impact'];

export interface ExorcismTaskInfo {
  ruleId: string;
  impact: Impact;
  wcag: string[];
  description: string;
  helpUrl: string;
  selector: string;
  hhId?: string;
}

/** A violation that needed no fix of its own because another fix resolved it. */
export interface IndirectRecord {
  task: ExorcismTaskInfo;
  reason: string;
}

export interface ExorcismTask extends ExorcismTaskInfo {
  target: Element;
}

export interface FixRecord {
  task: ExorcismTaskInfo;
  result: FixResult;
}

export interface ExorcismSummary {
  total: number;
  applied: number;
  failed: number;
  skipped: number;
  cancelled: boolean;
  levelBefore: number;
  levelAfter: number;
  startedAt: string;
  finishedAt: string;
  durationMs: number;
}

/** Visual feedback around each fix. host/cleansing.ts implements it. */
export interface CleansingPort {
  /** Bring the element into view before its fix. */
  before(el: Element, signal: AbortSignal): Promise<void>;
  /** Play the cleansing effect after the fix. Must not change the element. */
  after(el: Element): void;
}

export interface ExorcismOptions {
  doc: Document;
  fixers: FixerRegistry;
  /** Audit to plan from. When missing, run() audits first. */
  initialAudit?: AuditResult;
  /** Injectable for tests; defaults to axe. */
  audit?: (doc: Document) => Promise<AuditResult>;
  /** Delay between fixes. Default 350 ms; 0 for fast mode and tests. */
  pacingMs?: number;
  /** Re-audit after this many fixes. Default 5. */
  batchSize?: number;
  events?: EventBus;
  /** Active spirits weaken as violations disappear. */
  spirits?: SpiritRegistry;
  /** Called once when an active spirit has no related violations left. */
  onBanish?: (id: SpiritId) => void | Promise<void>;
  cleansing?: CleansingPort;
  /** Re-read each fixed element in the Void when it is active. Default true. */
  voidReread?: boolean;
  signal?: AbortSignal;
}

const IMPACT_RANK: Record<Impact, number> = { critical: 0, serious: 1, moderate: 2, minor: 3 };

const FAKE_BUTTON: Omit<ExorcismTaskInfo, 'selector'> = {
  ruleId: 'fake-button',
  impact: 'serious',
  wcag: ['2.1.1', '4.1.2'],
  description: 'Clickable element cannot be reached or used with a keyboard',
  helpUrl: 'https://www.w3.org/WAI/WCAG22/Understanding/keyboard.html',
};

function selectorFor(el: Element): string {
  if (el.id) return `#${el.id}`;
  const hh = el.getAttribute('data-hh-id');
  if (hh) return `[data-hh-id="${hh}"]`;
  const cls = Array.from(el.classList).slice(0, 2).map((c) => `.${c}`).join('');
  return el.tagName.toLowerCase() + cls;
}

function ruleOrder(ruleId: string): number {
  // Images before links: an image's new alt text often names the link around it.
  if (ruleId === 'image-alt') return 0;
  if (ruleId === 'link-name') return 2;
  return 1;
}

/** Turn an audit into ordered fix tasks. Rules only the report-only fixer handles are left for a human. */
export function planTasks(violations: Violation[], fixers: FixerRegistry, doc: Document): ExorcismTask[] {
  const tasks: (ExorcismTask & { order: number })[] = [];
  let order = 0;

  for (const v of violations) {
    const fixer = fixers.forRule(v.id);
    if (!fixer || fixer.id === 'report-only') continue;
    for (const node of v.nodes) {
      if (!node.target) continue;
      tasks.push({
        ruleId: v.id, impact: v.impact, wcag: v.wcag, description: v.description, helpUrl: v.helpUrl,
        selector: node.selector || selectorFor(node.target), target: node.target, order: order++,
      });
    }
  }

  if (fixers.forRule('fake-button')) {
    for (const el of findFakeButtons(doc)) {
      tasks.push({ ...FAKE_BUTTON, selector: selectorFor(el), target: el, order: order++ });
    }
  }

  const voidFirst = (t: ExorcismTask) => (spiritsForRule(t.ruleId).includes('void') ? 0 : 1);
  tasks.sort(
    (a, b) =>
      IMPACT_RANK[a.impact] - IMPACT_RANK[b.impact] ||
      voidFirst(a) - voidFirst(b) ||
      ruleOrder(a.ruleId) - ruleOrder(b.ruleId) ||
      a.order - b.order,
  );
  return tasks.map((t) => ({ ...info(t), target: t.target }));
}

function info(task: ExorcismTask): ExorcismTaskInfo {
  const hhId = task.hhId ?? task.target.getAttribute('data-hh-id') ?? undefined;
  return {
    ruleId: task.ruleId, impact: task.impact, wcag: task.wcag,
    description: task.description, helpUrl: task.helpUrl, selector: task.selector,
    ...(hhId !== undefined ? { hhId } : {}),
  };
}

export class Exorcism {
  private readonly opts: ExorcismOptions;
  private readonly controller = new AbortController();
  private readonly auditFn: (doc: Document) => Promise<AuditResult>;
  private readonly records: FixRecord[] = [];
  private readonly indirectRecords: IndirectRecord[] = [];
  private readonly banished = new Set<SpiritId>();
  private baseline: Record<SpiritId, number> | null = null;
  private paused = false;
  private resumeGate: { promise: Promise<void>; resolve: () => void } | null = null;
  private runPromise: Promise<ExorcismSummary> | null = null;
  private active = false;
  private _latest: AuditResult | null = null;
  private _tasks: ExorcismTask[] = [];

  constructor(options: ExorcismOptions) {
    this.opts = options;
    this.auditFn = options.audit ?? ((doc) => runAudit(doc));
    options.signal?.addEventListener('abort', () => this.cancel(), { once: true });
  }

  get signal(): AbortSignal { return this.controller.signal; }
  get isPaused(): boolean { return this.paused; }
  get isRunning(): boolean { return this.active; }
  /** Fixes applied so far, in order. */
  get fixes(): readonly FixRecord[] { return this.records; }
  /** Violations resolved by another fix (e.g. a link named by its image's new alt). */
  get indirect(): readonly IndirectRecord[] { return this.indirectRecords; }
  /** Most recent audit (after the last batch). */
  get latestAudit(): AuditResult | null { return this._latest; }
  get tasks(): readonly ExorcismTaskInfo[] { return this._tasks.map(info); }

  pause(): void {
    if (this.paused) return;
    this.paused = true;
    let resolve!: () => void;
    const promise = new Promise<void>((r) => { resolve = r; });
    this.resumeGate = { promise, resolve };
  }

  resume(): void {
    if (!this.paused) return;
    this.paused = false;
    this.resumeGate?.resolve();
    this.resumeGate = null;
  }

  cancel(): void {
    if (this.controller.signal.aborted) return;
    this.controller.abort();
    this.resume();
  }

  /** Run the ritual once. Calling run() again returns the same promise. */
  run(): Promise<ExorcismSummary> {
    this.runPromise ??= this.execute();
    return this.runPromise;
  }

  /**
   * Revert every fix in reverse order (two fixes on one attribute unwind correctly).
   * Cancels a running exorcism first. Returns the number of fixes undone.
   */
  async undoAll(): Promise<number> {
    if (this.active && this.runPromise) {
      this.cancel();
      await this.runPromise.catch(() => undefined);
    }
    let undone = 0;
    for (let i = this.records.length - 1; i >= 0; i--) {
      try {
        this.records[i]!.result.undo();
        undone++;
      } catch (err) {
        console.error('[possessed] undo failed', err);
      }
    }
    this.records.length = 0;
    this.indirectRecords.length = 0;
    return undone;
  }

  // ── internals ────────────────────────────────────────────────────────────

  private emit: EventBus['emit'] = (type, event) => this.opts.events?.emit(type, event);

  private async gate(): Promise<void> {
    while (this.paused && !this.controller.signal.aborted) {
      await this.resumeGate?.promise;
    }
  }

  private sleep(ms: number): Promise<void> {
    // An abort listener added to an already-aborted signal never fires, so check first.
    if (ms <= 0 || this.controller.signal.aborted) return Promise.resolve();
    return new Promise((resolve) => {
      const timer = setTimeout(resolve, ms);
      this.controller.signal.addEventListener('abort', () => { clearTimeout(timer); resolve(); }, { once: true });
    });
  }

  private async reaudit(prevLevel: number): Promise<number> {
    const result = await this.auditFn(this.opts.doc);
    this._latest = result;
    const level = possessionLevel(result.violations);
    if (level !== prevLevel) this.emit('level:change', { type: 'level:change', level, prev: prevLevel });
    await this.weakenSpirits(result);
    return level;
  }

  /** Active spirits only weaken: new = current × (now / at start). Zero → banished. */
  private async weakenSpirits(result: AuditResult): Promise<void> {
    const spirits = this.opts.spirits;
    if (!spirits || !this.baseline) return;
    const now = intensitiesFromAudit(result.violations);
    for (const id of spirits.ids) {
      const current = spirits.intensityOf(id);
      const base = this.baseline[id];
      if (current === undefined || !base || this.banished.has(id)) continue;
      if (now[id] === 0) {
        this.banished.add(id);
        this.emit('spirit:banished', { type: 'spirit:banished', id });
        // The fade-out plays alongside the ritual; it must not hold up the next fix.
        void Promise.resolve()
          .then(() => this.opts.onBanish?.(id))
          .catch((err) => console.error('[possessed] banish failed', err));
        continue;
      }
      const next = Math.min(current, current * (now[id] / base));
      if (next < current) {
        spirits.setIntensity(id, next);
        this.emit('spirit:intensity', { type: 'spirit:intensity', id, intensity: next });
      }
    }
  }

  /** Why a task needs no fix, or null. */
  private skipReason(task: ExorcismTask): { reason: string; indirect: boolean } | null {
    if (!task.target.isConnected) return { reason: 'The element left the page.', indirect: false };
    // A link whose image now has alt text already has a name.
    if (task.ruleId === 'link-name' && task.target.querySelector('img[alt]:not([alt=""])')) {
      return { reason: 'Named by the new alt text of the image inside it.', indirect: true };
    }
    return null;
  }

  private reread(el: Element): void {
    if (this.opts.voidReread === false) return;
    const theVoid = this.opts.spirits?.get('void') as { active: boolean; reread?: (el: Element) => boolean } | undefined;
    if (theVoid?.active) theVoid.reread?.(el);
  }

  private async execute(): Promise<ExorcismSummary> {
    this.active = true;
    try {
      return await this.ritual();
    } finally {
      this.active = false;
    }
  }

  private async ritual(): Promise<ExorcismSummary> {
    const start = Date.now();
    const startedAt = new Date(start).toISOString();
    const { doc, fixers } = this.opts;
    const pacing = this.opts.pacingMs ?? 350;
    const batch = Math.max(1, this.opts.batchSize ?? 5);
    const signal = this.controller.signal;

    const initial = this.opts.initialAudit ?? (await this.auditFn(doc));
    this._latest = initial;
    this.baseline = intensitiesFromAudit(initial.violations);
    const levelBefore = possessionLevel(initial.violations);
    const tasks = planTasks(initial.violations, fixers, doc);
    this._tasks = tasks;

    this.emit('exorcism:start', { type: 'exorcism:start', total: tasks.length, levelBefore });

    let level = levelBefore;
    let applied = 0;
    let failed = 0;
    let skipped = 0;
    let processed = 0;
    let auditedAt = 0;

    for (let i = 0; i < tasks.length; i++) {
      await this.gate();
      if (signal.aborted) break;
      const task = tasks[i]!;

      const skip = this.skipReason(task);
      if (skip) {
        skipped++;
        if (skip.indirect) this.indirectRecords.push({ task: info(task), reason: skip.reason });
      } else {
        const fixer = fixers.forRule(task.ruleId);
        const ctx = { doc, ruleId: task.ruleId };
        if (!fixer || !fixer.canFix(task.target, ctx)) {
          skipped++;
        } else {
          this.emit('fix:start', { type: 'fix:start', task: info(task), index: i, total: tasks.length });
          try {
            await this.opts.cleansing?.before(task.target, signal);
            const result = await fixer.fix(task.target, ctx);
            const record: FixRecord = { task: info(task), result };
            this.records.push(record);
            applied++;
            this.emit('fix:done', { type: 'fix:done', record, done: processed + 1, total: tasks.length });
            this.opts.cleansing?.after(task.target);
            this.reread(task.target);
          } catch (err) {
            failed++;
            this.emit('fix:failed', { type: 'fix:failed', task: info(task), error: err instanceof Error ? err.message : String(err) });
          }
        }
      }

      processed++;
      if (processed % batch === 0 || i === tasks.length - 1) {
        level = await this.reaudit(level);
        auditedAt = processed;
      }
      this.emit('exorcism:progress', { type: 'exorcism:progress', done: processed, total: tasks.length, level });
      if (i < tasks.length - 1) await this.sleep(pacing);
    }

    // Cancelled mid-batch, or nothing to do: measure where we ended up.
    if (auditedAt !== processed || tasks.length === 0) level = await this.reaudit(level);

    const finished = Date.now();
    const summary: ExorcismSummary = {
      total: tasks.length, applied, failed, skipped,
      cancelled: signal.aborted,
      levelBefore, levelAfter: level,
      startedAt, finishedAt: new Date(finished).toISOString(), durationMs: finished - start,
    };
    this.emit('exorcism:done', { type: 'exorcism:done', summary });
    return summary;
  }
}
