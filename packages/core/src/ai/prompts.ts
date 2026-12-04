/**
 * prompts.ts — the two prompts and the post-processing rules shared by every
 * AI tier (on-device, cloud via the Worker, heuristic).
 *
 * Pure and DOM-free: the /api server function (apps/web/server) imports this
 * file too, so there is a single source of truth for the rules. After editing,
 * run `pnpm build:api`.
 */

export const ALT_MAX = 125;
export const NAME_MAX = 40;

/** Outputs that carry no information. Matched case-insensitively. */
export const GENERIC_WORDS: readonly string[] = [
  'button', 'image', 'img', 'link', 'click here', 'click', 'here', 'icon', 'graphic',
  'picture', 'photo', 'photograph', 'more', 'read more', 'untitled', 'null', 'undefined',
  'n/a', 'none', 'unknown', 'decorative',
];

export function altTextPrompt(context: string, inLinkOrButton = false): string {
  const lines = [
    'You write alt text for web accessibility.',
    'Rules: one sentence, under 125 characters, no "image of"/"picture of", describe purpose and essential content.',
    'If the image is purely decorative, answer exactly: DECORATIVE',
    'If the image is inside a link or button, describe the destination or action instead.',
  ];
  if (inLinkOrButton) lines.push('This image is inside a link or button.');
  lines.push(`Page context: ${context.slice(0, 600)}`);
  return lines.join('\n');
}

export function nameElementPrompt(html: string, context: string): string {
  return [
    'You name unlabeled interactive web elements for screen reader users.',
    'Return ONLY the name, max 40 characters, no quotes.',
    'Buttons: start with a verb ("Add to cart", "Open menu"). Links: name the destination.',
    `Element HTML: ${html.slice(0, 1500)}`,
    `Nearby text: ${context.slice(0, 600)}`,
  ].join('\n');
}

export interface PostProcessed {
  text: string;
  decorative: boolean;
}

const QUOTES = /^["'`“”‘’«»]+|["'`“”‘’«»]+$/g;
const LEADING_LABEL = /^(?:alt(?:\s*text)?|name|answer|label|accessible name|output)\s*[:\-–—]\s*/i;
const IMAGE_PREFIX =
  /^(?:an?\s+)?(?:image|picture|photo(?:graph)?|graphic|illustration)\s+(?:of|showing|depicting)\b\s*/i;
const TRAILING_JUNK = /[\s,;:\-–—]+$/;

function normaliseForCompare(s: string): string {
  return s.toLowerCase().replace(/[.!?…]+$/, '').trim();
}

export function isGeneric(s: string): boolean {
  return GENERIC_WORDS.includes(normaliseForCompare(s));
}

/** Truncate at a word boundary so the result is at most `max` characters. */
function truncate(s: string, max: number): string {
  if (s.length <= max) return s;
  const cut = s.slice(0, max + 1);
  const space = cut.lastIndexOf(' ');
  const out = space > 0 ? cut.slice(0, space) : s.slice(0, max);
  return out.replace(TRAILING_JUNK, '');
}

/**
 * postProcess — clean a raw model answer.
 * Returns null when the answer is empty or generic, so the caller falls
 * through to the next tier.
 */
export function postProcess(raw: string | null | undefined, kind: 'alt' | 'name'): PostProcessed | null {
  if (typeof raw !== 'string') return null;

  // Reasoning leaks: closed <think> blocks, then an unclosed one.
  let s = raw.replace(/<think>[\s\S]*?<\/think>/gi, '').replace(/<think>[\s\S]*$/i, '');

  // Keep only the first non-empty line.
  s = s.split(/\r?\n/).map((l) => l.trim()).find((l) => l.length > 0) ?? '';

  // Strip labels, quotes and "image of" prefixes until nothing changes.
  for (let i = 0; i < 10; i++) {
    const before = s;
    s = s.trim().replace(LEADING_LABEL, '').replace(QUOTES, '').trim().replace(IMAGE_PREFIX, '').trim();
    if (s === before) break;
  }

  s = s.replace(/\s+/g, ' ').trim();

  if (/^decorative\.?$/i.test(s)) {
    return kind === 'alt' ? { text: '', decorative: true } : null;
  }

  if (kind === 'name') s = s.replace(/\.+$/, '').trim();

  s = truncate(s, kind === 'alt' ? ALT_MAX : NAME_MAX).trim();
  if (!s) return null;

  s = s.charAt(0).toUpperCase() + s.slice(1);

  if (isGeneric(s)) return null;
  // Guard: a prefix can survive only if stripping produced it; re-check once.
  if (IMAGE_PREFIX.test(s)) return null;

  return { text: s, decorative: false };
}
