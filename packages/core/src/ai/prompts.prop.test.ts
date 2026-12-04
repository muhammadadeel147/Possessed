/**
 * PROPERTY TEST: postProcess output is always safe to use.
 * For any raw string: the result is null, or it is ≤ the length limit, non-empty,
 * never starts with "image of"/"picture of", and never equals a generic word.
 */

import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { postProcess, ALT_MAX, NAME_MAX, GENERIC_WORDS, altTextPrompt, nameElementPrompt } from './prompts';
import { runs } from '../test-support/runs';

const prefixes = fc.constantFrom(
  '', 'image of ', 'Image of ', 'picture of ', 'An image showing ', 'a photo of ', '"', "'", '“',
  'Alt text: ', 'Name: ', '<think>hmm</think>', '<think>unclosed ', 'image of image of ', '  ',
);
const rawArb = fc.oneof(
  fc.string(),
  fc.fullUnicodeString({ maxLength: 300 }),
  fc.tuple(prefixes, fc.string({ maxLength: 300 }), prefixes).map(([a, b, c]) => a + b + c),
  fc.tuple(prefixes, fc.constantFrom(...GENERIC_WORDS, 'DECORATIVE', 'Add to cart')).map(([a, b]) => a + b),
);
const kindArb = fc.constantFrom<'alt' | 'name'>('alt', 'name');

describe('postProcess property', () => {
  it('result is null or satisfies every rule', () => {
    fc.assert(
      fc.property(rawArb, kindArb, (raw, kind) => {
        const out = postProcess(raw, kind);
        if (out === null) return true;
        if (out.decorative) return kind === 'alt' && out.text === '';
        const t = out.text;
        const lower = t.toLowerCase();
        return (
          t.length > 0 &&
          t.length <= (kind === 'alt' ? ALT_MAX : NAME_MAX) &&
          !lower.startsWith('image of') &&
          !lower.startsWith('picture of') &&
          !GENERIC_WORDS.includes(lower.replace(/[.!?…]+$/, '').trim()) &&
          !t.includes('<think>')
        );
      }),
      { numRuns: runs(2000) },
    );
  });
});

describe('postProcess examples', () => {
  it('strips prefixes, quotes and reasoning', () => {
    expect(postProcess('<think>let me see</think> "Image of a lit candle"', 'alt')?.text).toBe('A lit candle');
  });
  it('detects decorative for alt only', () => {
    expect(postProcess('DECORATIVE', 'alt')).toEqual({ text: '', decorative: true });
    expect(postProcess('DECORATIVE', 'name')).toBeNull();
  });
  it('rejects generic answers', () => {
    expect(postProcess('Button.', 'name')).toBeNull();
    expect(postProcess('click here', 'name')).toBeNull();
  });
  it('truncates at a word boundary and drops trailing periods on names', () => {
    const out = postProcess('Add the black amber pillar candle to your wishlist now please.', 'name');
    expect(out!.text.length).toBeLessThanOrEqual(NAME_MAX);
    expect(out!.text.endsWith(' ')).toBe(false);
  });
  it('keeps only the first line', () => {
    expect(postProcess('Open cart\nThis button opens the cart drawer.', 'name')?.text).toBe('Open cart');
  });
});

describe('prompts', () => {
  it('match the steering text and cap inputs', () => {
    const alt = altTextPrompt('x'.repeat(900), true);
    expect(alt).toContain('If the image is purely decorative, answer exactly: DECORATIVE');
    expect(alt).toContain('This image is inside a link or button.');
    expect(alt.length).toBeLessThan(1100);
    const name = nameElementPrompt('<button></button>', 'ctx');
    expect(name).toContain('Return ONLY the name, max 40 characters, no quotes.');
  });
});
