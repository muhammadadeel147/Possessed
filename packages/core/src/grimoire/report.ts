/**
 * report.ts — the Grimoire: a serialisable record of an exorcism.
 */

import type { AuditResult, Violation } from '../audit/axe';
import type { ExorcismSummary, FixRecord, Impact, IndirectRecord } from '../exorcism/orchestrator';
import type { FixSource } from '../fixers/types';

export interface GrimoireFix {
  ruleId: string;
  impact: Impact;
  wcag: string[];
  description: string;
  helpUrl: string;
  selector: string;
  hhId?: string;
  source: FixSource;
  needsReview: boolean;
  note?: string;
  before: string;
  after: string;
}

export interface GrimoireUnresolved {
  ruleId: string;
  impact: Impact;
  description: string;
  helpUrl: string;
  wcag: string[];
  /** Best-practice rule rather than a WCAG failure. */
  lesserHaunting: boolean;
  nodes: { selector: string; html: string }[];
}

export interface GrimoireIndirect {
  ruleId: string;
  impact: Impact;
  selector: string;
  hhId?: string;
  reason: string;
}

export interface GrimoireStats {
  fixes: number;
  needsReview: number;
  bySource: Record<FixSource, number>;
  byImpact: Record<Impact, number>;
}

export interface Grimoire {
  url: string;
  title: string;
  startedAt: string;
  finishedAt: string;
  levelBefore: number;
  levelAfter: number;
  cancelled: boolean;
  fixes: GrimoireFix[];
  /** Violations resolved by another fix, e.g. a link named by its image's new alt text. */
  alsoCleansed: GrimoireIndirect[];
  unresolved: GrimoireUnresolved[];
  stats: GrimoireStats;
}

export interface BuildGrimoireInput {
  url: string;
  title: string;
  summary: ExorcismSummary;
  records: readonly FixRecord[];
  indirect?: readonly IndirectRecord[];
  /** Audit taken after the exorcism; its violations become the unresolved list. */
  finalAudit: AuditResult | null;
}

const SOURCES: FixSource[] = ['rule', 'prebaked', 'on-device', 'cloud', 'heuristic'];
const IMPACTS: Impact[] = ['critical', 'serious', 'moderate', 'minor'];

function unresolvedFrom(v: Violation): GrimoireUnresolved {
  return {
    ruleId: v.id,
    impact: v.impact,
    description: v.description,
    helpUrl: v.helpUrl,
    wcag: v.wcag,
    lesserHaunting: v.lesserHaunting,
    nodes: v.nodes.map((n) => ({ selector: n.selector, html: n.html.slice(0, 500) })),
  };
}

export function buildGrimoire(input: BuildGrimoireInput): Grimoire {
  const fixes: GrimoireFix[] = input.records.map(({ task, result }) => ({
    ruleId: result.ruleId || task.ruleId,
    impact: task.impact,
    wcag: task.wcag,
    description: task.description,
    helpUrl: task.helpUrl,
    selector: result.selector || task.selector,
    ...(result.hhId !== undefined ? { hhId: result.hhId } : {}),
    source: result.source,
    needsReview: result.needsReview,
    ...(result.note !== undefined ? { note: result.note } : {}),
    before: result.before,
    after: result.after,
  }));

  const bySource = Object.fromEntries(SOURCES.map((s) => [s, 0])) as Record<FixSource, number>;
  const byImpact = Object.fromEntries(IMPACTS.map((i) => [i, 0])) as Record<Impact, number>;
  for (const f of fixes) {
    bySource[f.source]++;
    byImpact[f.impact]++;
  }

  // WCAG failures first, then lesser hauntings; each by impact.
  const unresolved = (input.finalAudit?.violations ?? [])
    .map(unresolvedFrom)
    .sort(
      (a, b) =>
        Number(a.lesserHaunting) - Number(b.lesserHaunting) ||
        IMPACTS.indexOf(a.impact) - IMPACTS.indexOf(b.impact),
    );

  return {
    url: input.url,
    title: input.title,
    startedAt: input.summary.startedAt,
    finishedAt: input.summary.finishedAt,
    levelBefore: input.summary.levelBefore,
    levelAfter: input.summary.levelAfter,
    cancelled: input.summary.cancelled,
    fixes,
    alsoCleansed: (input.indirect ?? []).map(({ task, reason }) => ({
      ruleId: task.ruleId,
      impact: task.impact,
      selector: task.selector,
      ...(task.hhId !== undefined ? { hhId: task.hhId } : {}),
      reason,
    })),
    unresolved,
    stats: {
      fixes: fixes.length,
      needsReview: fixes.filter((f) => f.needsReview).length,
      bySource,
      byImpact,
    },
  };
}
