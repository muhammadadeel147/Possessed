/**
 * PROPERTY TEST: intensitiesFromAudit always returns values in [0, 1].
 */

import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { intensitiesFromAudit } from './spirit-coupling';
import type { Violation } from './axe';
import { runs } from '../test-support/runs';

const impactArb = fc.constantFrom<Violation['impact']>(
  'critical', 'serious', 'moderate', 'minor',
);

const violationArb: fc.Arbitrary<Violation> = fc.record({
  id: fc.constantFrom(
    'color-contrast', 'image-alt', 'button-name', 'region',
    'html-has-lang', 'target-size', 'label', 'link-name',
    'aria-label', 'landmark-no-duplicate-banner', 'custom-rule',
  ),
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

describe('intensitiesFromAudit property tests', () => {
  it('all returned intensities are in [0, 1]', () => {
    fc.assert(
      fc.property(
        fc.array(violationArb, { maxLength: 25 }),
        (violations) => {
          const result = intensitiesFromAudit(violations);
          return Object.values(result).every((v) => v >= 0 && v <= 1);
        },
      ),
      { numRuns: runs(500) },
    );
  });

  it('returns exactly 6 spirit keys', () => {
    fc.assert(
      fc.property(
        fc.array(violationArb, { maxLength: 10 }),
        (violations) => {
          const result = intensitiesFromAudit(violations);
          return Object.keys(result).length === 6;
        },
      ),
      { numRuns: runs(100) },
    );
  });

  it('spirits with no matching violations get intensity 0 (banished)', () => {
    // Violations only for void-related rules
    const voidOnly: Violation[] = [{
      id: 'image-alt', impact: 'critical', description: '', helpUrl: '',
      wcag: [], lesserHaunting: false,
      nodes: [{ selector: '', html: '', target: null }],
    }];
    const result = intensitiesFromAudit(voidOnly);
    // Tunnel has no related violations here
    expect(result.tunnel).toBe(0);
    // Void should be > 0
    expect(result.void).toBeGreaterThan(0);
  });
});

describe('intensitiesFromAudit unit checks', () => {
  it('color-contrast violations activate fog and drain', () => {
    const violations: Violation[] = [{
      id: 'color-contrast', impact: 'serious', description: '', helpUrl: '',
      wcag: [], lesserHaunting: false,
      nodes: Array.from({ length: 5 }, () => ({ selector: '', html: '', target: null })),
    }];
    const result = intensitiesFromAudit(violations);
    expect(result.fog).toBeGreaterThan(0);
    expect(result.drain).toBeGreaterThan(0);
  });
});
