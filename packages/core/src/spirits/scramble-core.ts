/**
 * scramble-core.ts — pure functions for The Scramble spirit.
 *
 * Key invariants (all enforced, verified by property tests):
 * - Word count unchanged.
 * - Each word's length unchanged.
 * - First and last letters of each word unchanged.
 * - All whitespace and punctuation unchanged.
 * - Words shorter than 4 letters are returned as-is.
 * - Only interior letters are touched.
 */

/** Seeded LCG RNG — deterministic for tests, cheap for production. */
export interface Rng {
  /** Returns a float in [0, 1). */
  next(): number;
}

export function lcgRng(seed: number): Rng {
  let s = seed >>> 0;
  return {
    next() {
      s = (Math.imul(1664525, s) + 1013904223) >>> 0;
      return s / 0x100000000;
    },
  };
}

/** Mirror-confusion pairs (both directions). */
const MIRROR_PAIRS: [string, string][] = [
  ['b', 'd'],
  ['p', 'q'],
  ['m', 'w'],
  ['n', 'u'],
];

const MIRROR_MAP = new Map<string, string>();
for (const [a, b] of MIRROR_PAIRS) {
  MIRROR_MAP.set(a, b);
  MIRROR_MAP.set(b, a);
  MIRROR_MAP.set(a.toUpperCase(), b.toUpperCase());
  MIRROR_MAP.set(b.toUpperCase(), a.toUpperCase());
}

/**
 * Preserve the case pattern of `original` onto `mutated`.
 * Both strings must be the same length.
 */
function preserveCase(original: string, mutated: string): string {
  let result = '';
  for (let i = 0; i < original.length; i++) {
    const o = original[i]!;
    const m = mutated[i]!;
    result += o === o.toUpperCase() ? m.toUpperCase() : m.toLowerCase();
  }
  return result;
}

/**
 * scrambleWord — scramble one word's interior letters.
 *
 * Returns the original word unchanged if:
 * - Length < 4
 * - No interior letters exist
 *
 * Otherwise, with equal probability either:
 * (a) swaps two distinct interior letters, or
 * (b) mirror-confuses one interior letter if a mirror pair exists.
 */
export function scrambleWord(word: string, rng: Rng, _intensity: number): string {
  if (word.length < 4) return word;

  const interior = word.slice(1, word.length - 1);
  const lower = interior.toLowerCase();

  // Decide: swap (0) or mirror (1)
  const mode = rng.next() < 0.5 ? 'swap' : 'mirror';

  if (mode === 'mirror') {
    // Find interior positions that have a mirror pair
    const mirrorPositions: number[] = [];
    for (let i = 0; i < lower.length; i++) {
      if (MIRROR_MAP.has(lower[i]!)) mirrorPositions.push(i);
    }
    if (mirrorPositions.length > 0) {
      const idx = mirrorPositions[Math.floor(rng.next() * mirrorPositions.length)]!;
      const chars = lower.split('');
      chars[idx] = MIRROR_MAP.get(lower[idx]!)!;
      const mutated = word[0] + preserveCase(interior, chars.join('')) + word[word.length - 1];
      return mutated;
    }
    // Fall through to swap if no mirror pairs
  }

  // Swap two distinct interior positions
  if (interior.length < 2) return word;
  const a = Math.floor(rng.next() * interior.length);
  let b = Math.floor(rng.next() * interior.length);
  // Ensure distinct positions (try once more)
  if (b === a) b = (a + 1) % interior.length;
  if (b === a) return word; // only 1 interior letter, can't swap

  const chars = interior.split('');
  [chars[a], chars[b]] = [chars[b]!, chars[a]!];
  const swapped = chars.join('');
  return word[0] + preserveCase(interior, swapped) + word[word.length - 1];
}

/**
 * Splits text into tokens: words and non-word separators.
 * Separators include whitespace, punctuation, and anything that isn't a letter.
 */
export function tokenise(text: string): string[] {
  // Split on boundaries between word-chars and non-word-chars
  return text.split(/(\b|\B)/).reduce<string[]>((acc, part) => {
    // Further split each part into sequences of letters vs non-letters
    const pieces = part.match(/[a-zA-ZÀ-ÿ]+|[^a-zA-ZÀ-ÿ]+/g);
    if (pieces) acc.push(...pieces);
    return acc;
  }, []);
}

/**
 * scrambleText — scramble all words in a string.
 * Preserves whitespace, punctuation, and all non-word tokens exactly.
 */
export function scrambleText(text: string, rng: Rng, intensity: number): string {
  const tokens = tokenise(text);
  return tokens
    .map((token) =>
      /^[a-zA-ZÀ-ÿ]+$/.test(token) ? scrambleWord(token, rng, intensity) : token,
    )
    .join('');
}
