/**
 * PROPERTY TEST: scrambleWord / scrambleText invariants.
 *
 * For any word with ≥ 4 letters, scrambleWord must:
 * 1. Preserve word length.
 * 2. Preserve first and last letters.
 * 3. Not change words shorter than 4 letters.
 *
 * For any text string, scrambleText must:
 * 1. Preserve word count.
 * 2. Preserve length of each word.
 * 3. Preserve first and last letters of each word.
 * 4. Preserve all whitespace and punctuation tokens exactly.
 */

import { describe, it } from 'vitest';
import * as fc from 'fast-check';
import { scrambleWord, scrambleText, lcgRng, tokenise } from './scramble-core';
import { runs } from '../test-support/runs';

/** Arbitrary word of only ASCII letters, length 1–20. */
const wordArb = fc.stringMatching(/^[a-zA-Z]{1,20}$/);

/** Arbitrary intensity in [0, 1]. */
const intensityArb = fc.float({ min: 0, max: 1, noNaN: true });

describe('scrambleWord property tests', () => {
  it('preserves word length', () => {
    fc.assert(
      fc.property(wordArb, intensityArb, fc.integer(), (word, intensity, seed) => {
        const rng = lcgRng(seed);
        const result = scrambleWord(word, rng, intensity);
        return result.length === word.length;
      }),
      { numRuns: runs(500) },
    );
  });

  it('preserves first and last letters', () => {
    fc.assert(
      fc.property(wordArb, intensityArb, fc.integer(), (word, intensity, seed) => {
        const rng = lcgRng(seed);
        const result = scrambleWord(word, rng, intensity);
        if (word.length === 0) return true;
        return (
          result[0]!.toLowerCase() === word[0]!.toLowerCase() &&
          result[result.length - 1]!.toLowerCase() === word[word.length - 1]!.toLowerCase()
        );
      }),
      { numRuns: runs(500) },
    );
  });

  it('leaves words shorter than 4 letters unchanged', () => {
    fc.assert(
      fc.property(
        fc.stringMatching(/^[a-zA-Z]{1,3}$/),
        intensityArb,
        fc.integer(),
        (word, intensity, seed) => {
          const rng = lcgRng(seed);
          return scrambleWord(word, rng, intensity) === word;
        },
      ),
      { numRuns: runs(300) },
    );
  });
});

describe('scrambleText property tests', () => {
  /** Arbitrary text with words, spaces, punctuation. */
  const textArb = fc.array(
    fc.oneof(
      fc.stringMatching(/^[a-zA-Z]{2,10}$/),
      fc.constant(' '),
      fc.constant(', '),
      fc.constant('. '),
      fc.constant('! '),
    ),
    { minLength: 1, maxLength: 20 },
  ).map((parts) => parts.join(''));

  it('preserves all non-word tokens exactly', () => {
    fc.assert(
      fc.property(textArb, intensityArb, fc.integer(), (text, intensity, seed) => {
        const rng = lcgRng(seed);
        const original = tokenise(text);
        const result = tokenise(scrambleText(text, rng, intensity));

        if (original.length !== result.length) return false;

        for (let i = 0; i < original.length; i++) {
          const o = original[i]!;
          const r = result[i]!;
          // Non-word tokens must be identical
          if (!/^[a-zA-ZÀ-ÿ]+$/.test(o) && o !== r) return false;
        }
        return true;
      }),
      { numRuns: runs(300) },
    );
  });

  it('preserves word lengths and boundary letters', () => {
    fc.assert(
      fc.property(textArb, intensityArb, fc.integer(), (text, intensity, seed) => {
        const rng = lcgRng(seed);
        const originalTokens = tokenise(text);
        const resultTokens = tokenise(scrambleText(text, rng, intensity));

        if (originalTokens.length !== resultTokens.length) return false;

        for (let i = 0; i < originalTokens.length; i++) {
          const o = originalTokens[i]!;
          const r = resultTokens[i]!;
          if (!/^[a-zA-ZÀ-ÿ]+$/.test(o)) continue; // skip non-word tokens
          if (o.length !== r.length) return false;
          if (o.length >= 4) {
            // first and last must match (case-insensitive)
            if (o[0]!.toLowerCase() !== r[0]!.toLowerCase()) return false;
            if (o[o.length - 1]!.toLowerCase() !== r[r.length - 1]!.toLowerCase()) return false;
          }
        }
        return true;
      }),
      { numRuns: runs(300) },
    );
  });
});
