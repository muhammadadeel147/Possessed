/**
 * PROPERTY TEST: tremorOffset invariants.
 *
 * 1. |tremorOffset| ≤ maxAmplitude(intensity) for all t, intensity, seed.
 * 2. maxAmplitude is monotonically non-decreasing in intensity.
 */

import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { tremorOffset, tremorMaxAmplitude } from './tremor';
import { runs } from '../test-support/runs';

describe('tremorOffset property tests', () => {
  it('magnitude never exceeds maxAmplitude', () => {
    fc.assert(
      fc.property(
        fc.float({ min: Math.fround(0), max: Math.fround(100), noNaN: true }),
        fc.float({ min: Math.fround(0.01), max: Math.fround(1), noNaN: true }),
        fc.float({ min: Math.fround(0), max: Math.fround(1000), noNaN: true }),
        (t, intensity, seed) => {
          const [dx, dy] = tremorOffset(t, intensity, seed);
          const maxAmp = tremorMaxAmplitude(intensity);
          const magnitude = Math.sqrt(dx * dx + dy * dy);
          return magnitude <= maxAmp + 0.001;
        },
      ),
      { numRuns: runs(1000) },
    );
  });

  it('maxAmplitude is monotonically non-decreasing in intensity', () => {
    fc.assert(
      fc.property(
        fc.tuple(
          fc.float({ min: Math.fround(0.1), max: Math.fround(0.99), noNaN: true }),
          fc.float({ min: Math.fround(0.1), max: Math.fround(1.0), noNaN: true }),
        ).filter(([a, b]) => a <= b),
        ([low, high]) => tremorMaxAmplitude(low) <= tremorMaxAmplitude(high) + 0.001,
      ),
      { numRuns: runs(500) },
    );
  });
});

describe('tremorOffset unit checks', () => {
  it('returns small values at near-zero intensity', () => {
    const [dx, dy] = tremorOffset(0, 0.001, 0);
    expect(Math.abs(dx)).toBeLessThan(5);
    expect(Math.abs(dy)).toBeLessThan(5);
  });

  it('produces a defined result at any inputs', () => {
    const [dx, dy] = tremorOffset(0.5, 0.5, 42);
    expect(typeof dx).toBe('number');
    expect(typeof dy).toBe('number');
    expect(isNaN(dx)).toBe(false);
    expect(isNaN(dy)).toBe(false);
  });
});
