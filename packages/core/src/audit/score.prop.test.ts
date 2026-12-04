/**
 * PROPERTY TESTS: possessionLevel invariants.
 *
 * 1. Level is always in [0, 100].
 * 2. Empty input gives 0.
 * 3. Adding any violation never decreases the level (monotonic).
 * 4. Removing a violation never increases it.
 * 5. Level is invariant to the order of violations.
 */

import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { possessionLevel } from './score';
import type { Violation } from './axe';
import { runs } from '../test-support/runs';

const impactArb = fc.constantFrom<Violation['impact']>(
  'critical', 'serious', 'moderate', 'minor',
);

const violationArb: fc.Arbitrary<Violation> = fc.record({
  id: fc.string({ minLength: 1, maxLength: 20 }),
  impact: impactArb,
  description: fc.string(),
  helpUrl: fc.string(),
  wcag: fc.array(fc.string()),
  lesserHaunting: fc.boolean(),
  nodes: fc.array(
    fc.record({ selector: fc.string(), html: fc.string(), target: fc.constant(null) }),
    { minLength: 1, maxLength: 20 },
  ),
});

const violationsArb = fc.array(violationArb, { maxLength: 30 });

describe('possessionLevel property tests', () => {
  it('is always in [0, 100]', () => {
    fc.assert(
      fc.property(violationsArb, (violations) => {
        const level = possessionLevel(violations);
        return level >= 0 && level <= 100;
      }),
      { numRuns: runs(500) },
    );
  });

  it('empty input gives 0', () => {
    expect(possessionLevel([])).toBe(0);
  });

  it('adding a violation never decreases the level (monotonic)', () => {
    fc.assert(
      fc.property(violationsArb, violationArb, (base, extra) => {
        const before = possessionLevel(base);
        // Only add non-lesserHaunting violations (those affect the score)
        const withExtra = [...base, { ...extra, lesserHaunting: false }];
        const after = possessionLevel(withExtra);
        return after >= before;
      }),
      { numRuns: runs(300) },
    );
  });

  it('removing a violation never increases the level', () => {
    fc.assert(
      fc.property(
        fc.array(violationArb, { minLength: 1, maxLength: 20 }),
        fc.integer({ min: 0, max: 19 }),
        (violations, removeIdx) => {
          if (violations.length === 0) return true;
          const idx = removeIdx % violations.length;
          const full = possessionLevel(violations);
          const reduced = possessionLevel(violations.filter((_, i) => i !== idx));
          return reduced <= full;
        },
      ),
      { numRuns: runs(300) },
    );
  });

  it('level is invariant to violation order', () => {
    fc.assert(
      fc.property(violationsArb, fc.integer(), (violations, seed) => {
        // Shuffle with a seeded approach
        const shuffled = [...violations].sort(() => ((seed % 7) > 3 ? 1 : -1));
        return possessionLevel(violations) === possessionLevel(shuffled);
      }),
      { numRuns: runs(300) },
    );
  });
});

describe('possessionLevel unit checks', () => {
  it('high critical violations give a high score', () => {
    const violations: Violation[] = Array.from({ length: 10 }, (_, i) => ({
      id: `rule-${i}`,
      impact: 'critical' as const,
      description: 'test',
      helpUrl: '',
      wcag: [],
      lesserHaunting: false,
      nodes: Array.from({ length: 15 }, () => ({ selector: '', html: '', target: null })),
    }));
    const level = possessionLevel(violations);
    expect(level).toBeGreaterThanOrEqual(70);
  });

  it('lesserHaunting violations do not increase the score', () => {
    const base: Violation[] = [{
      id: 'rule-1', impact: 'critical', description: '', helpUrl: '', wcag: [],
      lesserHaunting: false,
      nodes: [{ selector: '', html: '', target: null }],
    }];
    const withBP: Violation[] = [...base, {
      id: 'bp-rule', impact: 'critical', description: '', helpUrl: '', wcag: [],
      lesserHaunting: true,
      nodes: Array.from({ length: 15 }, () => ({ selector: '', html: '', target: null })),
    }];
    expect(possessionLevel(base)).toBe(possessionLevel(withBP));
  });
});
