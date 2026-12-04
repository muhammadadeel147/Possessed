/**
 * Heuristic provider — no AI. Always returns an answer (it is the last tier).
 * Output is always flagged for human review by the fixers.
 */

import type { AiAnswer, AiProvider, ElementRequest, ImageRequest } from '../types';

export const FALLBACK_IMAGE = 'Unlabelled image';
export const FALLBACK_BUTTON = 'Unlabelled button';
export const FALLBACK_LINK = 'Unlabelled link';
export const FALLBACK_CONTROL = 'Unlabelled field';

// ── Filenames ──────────────────────────────────────────────────────────────

/** Camera/screenshot names that carry no meaning: IMG_4821, DSC_0042, P1040892, DSCF2201… */
const CAMERA_NAME = /^(?:img|dsc|dscf|dscn|dcim|pxl|mvimg|photo|image|screenshot|screen shot|untitled|p)[-_ ]?\d{2,}[\w-]*$/i;
const HASHY = /^[a-f0-9]{8,}$/i;

export function stripExtensions(name: string): string {
  return name.replace(/(?:\.[a-z0-9]{2,5})+$/i, '');
}

/** "red_running-shoes_02.jpg" → "Red running shoes". Returns null for meaningless names. */
export function humaniseFilename(src: string): string | null {
  let file: string;
  try {
    file = decodeURIComponent(new URL(src, 'https://x').pathname.split('/').pop() ?? '');
  } catch {
    file = src;
  }
  const base = stripExtensions(file).trim();
  if (!base || CAMERA_NAME.test(base) || HASHY.test(base)) return null;
  const words = base
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .split(/[-_\s.]+/)
    .filter((w) => w && !/^\d+$/.test(w) && !HASHY.test(w) && !/^(?:copy|final|v\d+|\d+x\d*|@\dx)$/i.test(w));
  if (words.length === 0) return null;
  const text = words.join(' ').toLowerCase();
  return text.charAt(0).toUpperCase() + text.slice(1);
}

// ── Icon dictionary ────────────────────────────────────────────────────────

interface IconEntry {
  tokens: string[];
  button: string;
  link: string;
}

const OBJECTS: Record<string, string> = { cart: 'cart', bag: 'bag', basket: 'basket', menu: 'menu', search: 'search', modal: 'dialog', dialog: 'dialog' };

const ICONS: IconEntry[] = [
  { tokens: ['cart', 'bag', 'basket', 'trolley', 'shopping'], button: 'Open cart', link: 'Cart' },
  { tokens: ['heart', 'wishlist', 'favourite', 'favorite', 'like'], button: 'Add to wishlist', link: 'Wishlist' },
  { tokens: ['search', 'magnifier', 'magnifying', 'loupe'], button: 'Search', link: 'Search' },
  { tokens: ['menu', 'hamburger', 'burger', 'bars'], button: 'Open menu', link: 'Menu' },
  { tokens: ['plus', 'increment', 'increase'], button: 'Increase quantity', link: 'Increase quantity' },
  { tokens: ['minus', 'decrement', 'decrease', 'subtract'], button: 'Decrease quantity', link: 'Decrease quantity' },
  { tokens: ['trash', 'delete', 'bin', 'remove'], button: 'Delete', link: 'Delete' },
  { tokens: ['user', 'account', 'profile', 'avatar'], button: 'Open account', link: 'Account' },
  { tokens: ['share'], button: 'Share', link: 'Share' },
  { tokens: ['twitter'], button: 'Share on X', link: 'X (Twitter)' },
  { tokens: ['instagram'], button: 'Share on Instagram', link: 'Instagram' },
  { tokens: ['facebook'], button: 'Share on Facebook', link: 'Facebook' },
  { tokens: ['youtube'], button: 'Play on YouTube', link: 'YouTube' },
];

const CLOSE = ['close', 'times', 'dismiss', 'cross'];
const PREV = ['left', 'prev', 'previous', 'back'];
const NEXT = ['right', 'next', 'forward'];
const ARROWS = ['chevron', 'arrow', 'caret', 'angle'];

const HOSTS: Record<string, string> = {
  'x.com': 'X (Twitter)', 'twitter.com': 'X (Twitter)', 'instagram.com': 'Instagram',
  'facebook.com': 'Facebook', 'youtube.com': 'YouTube', 'linkedin.com': 'LinkedIn',
  'tiktok.com': 'TikTok', 'pinterest.com': 'Pinterest', 'github.com': 'GitHub',
};

const TEXT_SYMBOLS: Record<string, { button: string; link: string }> = {
  '+': { button: 'Increase quantity', link: 'Increase quantity' },
  '−': { button: 'Decrease quantity', link: 'Decrease quantity' },
  '-': { button: 'Decrease quantity', link: 'Decrease quantity' },
  '–': { button: 'Decrease quantity', link: 'Decrease quantity' },
  '×': { button: 'Close', link: 'Close' },
  'x': { button: 'Close', link: 'Close' },
  '✕': { button: 'Close', link: 'Close' },
  '‹': { button: 'Previous', link: 'Previous' },
  '›': { button: 'Next', link: 'Next' },
  '<': { button: 'Previous', link: 'Previous' },
  '>': { button: 'Next', link: 'Next' },
};

export function tokenise(values: string[]): string[] {
  return values
    .flatMap((v) => v.replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase().split(/[^a-z0-9]+/))
    .filter(Boolean);
}

/** Dictionary lookup over hint tokens. Exported for tests. */
export function nameFromTokens(tokens: string[], role: 'button' | 'link'): string | null {
  const has = (list: string[]) => list.some((t) => tokens.includes(t));
  if (has(CLOSE)) {
    const obj = tokens.map((t) => OBJECTS[t]).find(Boolean);
    return obj ? `Close ${obj}` : 'Close';
  }
  if (has(ARROWS) || has(['prev', 'previous', 'next'])) {
    if (has(PREV)) return 'Previous';
    if (has(NEXT)) return 'Next';
  }
  for (const entry of ICONS) {
    if (has(entry.tokens)) return role === 'link' ? entry.link : entry.button;
  }
  return null;
}

/** Known social hosts and mailto/tel links. */
function hostName(href: string): string | null {
  try {
    const url = new URL(href, 'https://site.invalid');
    if (url.protocol === 'mailto:') return 'Email us';
    if (url.protocol === 'tel:') return 'Call us';
    return HOSTS[url.hostname.replace(/^www\./, '')] ?? null;
  } catch {
    return null;
  }
}

/** Tiny images (≤ 16px both ways) and thin dividers/spacers (≤ 4px either way). */
export function isDecorativeBySize(req: Pick<ImageRequest, 'width' | 'height'>): boolean {
  if (req.width === undefined || req.height === undefined) return false;
  return (req.width <= 16 && req.height <= 16) || req.width <= 4 || req.height <= 4;
}

function nameFromHref(href: string): string | null {
  try {
    const url = new URL(href, 'https://site.invalid');
    const known = hostName(href);
    if (known) return known;
    const host = url.hostname.replace(/^www\./, '');
    const segs = url.pathname.split('/').filter(Boolean);
    const last = segs[segs.length - 1];
    if (!last) return host === 'site.invalid' ? 'Home' : host;
    return humaniseFilename(last);
  } catch {
    return null;
  }
}

function firstUseful(...values: (string | undefined)[]): string | null {
  for (const v of values) {
    const t = v?.replace(/\s+/g, ' ').trim();
    if (t && t.length <= 120) return t;
  }
  return null;
}

// ── Provider ───────────────────────────────────────────────────────────────

export class HeuristicProvider implements AiProvider {
  readonly id = 'heuristic' as const;

  async available(): Promise<boolean> {
    return true;
  }

  async describeImage(req: ImageRequest): Promise<AiAnswer> {
    const confident = this.confidentImage(req);
    if (confident) return confident;
    const text =
      firstUseful(req.title, req.figcaption) ??
      humaniseFilename(req.src) ??
      firstUseful(req.nearbyText, req.nearestHeading) ??
      FALLBACK_IMAGE;
    return { text, source: 'heuristic' };
  }

  /**
   * Answers precise enough to skip the AI: dividers/spacers/pixels for images.
   * Real-Groq testing showed the vision model describes the full source image
   * of a 3px divider, so these never go to an AI tier.
   */
  confidentImage(req: ImageRequest): AiAnswer | null {
    return isDecorativeBySize(req) || /(?:pixel|beacon|tracking|spacer)\b/i.test(req.src)
      ? { text: '', decorative: true, source: 'heuristic' }
      : null;
  }

  /**
   * Answers precise enough to skip the AI: author-provided text, symbol buttons,
   * icon-dictionary matches and known social hosts. Real-Groq testing showed the
   * model overrides clear hints (a heart icon with class "wishlist" became
   * "Add to Basket" because of nearby text).
   */
  confidentName(req: ElementRequest): AiAnswer | null {
    const role = req.role === 'link' ? 'link' : 'button';

    const direct = firstUseful(req.title, req.describedBy);
    if (direct) return { text: direct, source: 'heuristic' };

    const symbol = TEXT_SYMBOLS[req.text.trim().toLowerCase()];
    if (symbol) return { text: symbol[role], source: 'heuristic' };

    const fromIcons = nameFromTokens(tokenise([...req.iconHints, ...req.classHints, ...req.dataHints]), role);
    if (fromIcons) return { text: fromIcons, source: 'heuristic' };

    const host = req.href ? hostName(req.href) : null;
    if (host) return { text: host, source: 'heuristic' };

    return null;
  }

  async nameElement(req: ElementRequest): Promise<AiAnswer> {
    const confident = this.confidentName(req);
    if (confident) return confident;

    const fromHref = req.href ? nameFromHref(req.href) : null;
    if (fromHref) return { text: fromHref, source: 'heuristic' };

    const fallback =
      req.role === 'link' ? FALLBACK_LINK : req.role === 'control' ? FALLBACK_CONTROL : FALLBACK_BUTTON;
    return { text: fallback, source: 'heuristic' };
  }
}
