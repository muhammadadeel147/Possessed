/**
 * spirit-coupling.ts — derives per-spirit intensities from an audit result.
 *
 * From spirits.md:
 *   Intensity = clamp(0.15 + weighted_violations / 20, 0, 1)
 *   Spirit is "banished" (intensity = 0) when it has no related violations.
 *
 * Fog and Drain share the same rules (both respond to contrast issues).
 */

import type { Violation } from './axe';
import type { SpiritId } from '../spirits/types';

const IMPACT_WEIGHT: Record<Violation['impact'], number> = {
  critical: 10,
  serious: 6,
  moderate: 3,
  minor: 1,
};

/** Rules that activate each spirit. Prefix matches are supported (e.g. "landmark-"). */
const SPIRIT_RULES: Record<SpiritId, string[]> = {
  fog:     ['color-contrast', 'color-contrast-enhanced', 'link-in-text-block'],
  drain:   ['color-contrast', 'color-contrast-enhanced', 'link-in-text-block'],
  tunnel:  ['region', 'landmark-', 'bypass', 'skip-link'],
  scramble:['html-has-lang', 'valid-lang', 'meta-viewport'],
  tremor:  ['target-size', 'scrollable-region-focusable'],
  void:    ['image-alt', 'button-name', 'link-name', 'label',
            'input-button-name', 'aria-', 'frame-title'],
};

function matches(ruleId: string, patterns: string[]): boolean {
  return patterns.some((p) => ruleId === p || ruleId.startsWith(p));
}

/** Spirits that an axe rule feeds, e.g. 'image-alt' → ['void']. */
export function spiritsForRule(ruleId: string): SpiritId[] {
  return (Object.keys(SPIRIT_RULES) as SpiritId[]).filter((id) => matches(ruleId, SPIRIT_RULES[id]!));
}

function weightedCount(violations: Violation[], patterns: string[]): number {
  return violations
    .filter((v) => matches(v.id, patterns))
    .reduce((sum, v) => sum + IMPACT_WEIGHT[v.impact] * v.nodes.length, 0);
}

/**
 * intensitiesFromAudit — returns a Record mapping each SpiritId to an
 * intensity in [0, 1]. Spirits with no related violations get 0 (banished).
 */
export function intensitiesFromAudit(
  violations: Violation[],
): Record<SpiritId, number> {
  // Exclude best-practice violations from spirit coupling
  const wcag = violations.filter((v) => !v.lesserHaunting);

  const result = {} as Record<SpiritId, number>;

  for (const id of Object.keys(SPIRIT_RULES) as SpiritId[]) {
    const patterns = SPIRIT_RULES[id]!;
    const w = weightedCount(wcag, patterns);

    if (w === 0) {
      result[id] = 0; // banished
    } else {
      result[id] = Math.max(0, Math.min(1, 0.15 + w / 20));
    }
  }

  return result;
}
