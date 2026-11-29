/**
 * score.ts — Possession Level calculation.
 *
 * Formula (from master prompt):
 *   W = Σ weight × min(nodes, 15)
 *   level = round(100 × (1 − e^(−W/60)))
 *
 * Weights: critical=10, serious=6, moderate=3, minor=1
 * Node count per rule is capped at 15 to prevent one rule dominating.
 */

import type { Violation } from './axe';
import type { SpiritId } from '../spirits/types';

const IMPACT_WEIGHT: Record<Violation['impact'], number> = {
  critical: 10,
  serious: 6,
  moderate: 3,
  minor: 1,
};

const NODE_CAP = 15;

/** Possession Level: 0–100, rounded integer. */
export function possessionLevel(violations: Violation[]): number {
  // Exclude "lesser hauntings" (best-practice) from the score
  const wcag = violations.filter((v) => !v.lesserHaunting);
  const W = wcag.reduce((sum, v) => {
    const weight = IMPACT_WEIGHT[v.impact];
    const count = Math.min(v.nodes.length, NODE_CAP);
    return sum + weight * count;
  }, 0);

  const level = Math.round(100 * (1 - Math.exp(-W / 60)));
  return Math.max(0, Math.min(100, level));
}

export interface ImpactBreakdown {
  critical: number;
  serious: number;
  moderate: number;
  minor: number;
}

export interface ScoreBreakdown {
  level: number;
  byImpact: ImpactBreakdown;
  bySpirit: Partial<Record<SpiritId, number>>;
  totalViolationNodes: number;
}

/** Full breakdown for display in the Séance Console. */
export function breakdown(violations: Violation[]): ScoreBreakdown {
  const level = possessionLevel(violations);

  const byImpact: ImpactBreakdown = {
    critical: 0, serious: 0, moderate: 0, minor: 0,
  };
  for (const v of violations.filter((v) => !v.lesserHaunting)) {
    byImpact[v.impact] += v.nodes.length;
  }

  const totalViolationNodes = Object.values(byImpact).reduce((a, b) => a + b, 0);

  // Per-spirit contribution (sum of weighted node counts for that spirit's rules)
  const bySpirit: Partial<Record<SpiritId, number>> = {};
  // Mapping is defined in spirit-coupling.ts; we do a simple pass here
  // using the same mapping for display purposes
  const spiritRuleMap = getSpiritRuleMap();
  for (const [id, rules] of Object.entries(spiritRuleMap) as [SpiritId, string[]][]) {
    const spiritViolations = violations.filter(
      (v) => !v.lesserHaunting && rules.some((r) => v.id === r || v.id.startsWith(r)),
    );
    if (spiritViolations.length > 0) {
      bySpirit[id] = spiritViolations.reduce((sum, v) => {
        return sum + IMPACT_WEIGHT[v.impact] * Math.min(v.nodes.length, NODE_CAP);
      }, 0);
    }
  }

  return { level, byImpact, bySpirit, totalViolationNodes };
}

// Shared mapping (kept in sync with spirit-coupling.ts)
function getSpiritRuleMap(): Record<SpiritId, string[]> {
  return {
    fog:     ['color-contrast', 'color-contrast-enhanced', 'link-in-text-block'],
    drain:   ['color-contrast', 'color-contrast-enhanced', 'link-in-text-block'],
    tunnel:  ['region', 'landmark-', 'bypass', 'skip-link'],
    scramble:['html-has-lang', 'valid-lang', 'meta-viewport'],
    tremor:  ['target-size', 'scrollable-region-focusable'],
    void:    ['image-alt', 'button-name', 'link-name', 'label', 'input-button-name', 'aria-', 'frame-title'],
  };
}
