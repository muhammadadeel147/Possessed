/**
 * contrast-math.ts — WCAG 2.x relative luminance and contrast ratio.
 *
 * Uses culori for colour parsing (handles all CSS colour formats including
 * named colours, hex, rgb(), hsl(), oklch(), etc.).
 */

import { parse, converter, formatHex } from 'culori';

const toRgb = converter('rgb');

/** sRGB linearisation per WCAG 2.x (IEC 61966-2-1). */
function linearise(c: number): number {
  const val = Math.max(0, Math.min(1, c));
  return val <= 0.04045 ? val / 12.92 : Math.pow((val + 0.055) / 1.055, 2.4);
}

/** Relative luminance of an RGB colour in [0, 1]. */
export function relativeLuminance(r: number, g: number, b: number): number {
  return 0.2126 * linearise(r) + 0.7152 * linearise(g) + 0.0722 * linearise(b);
}

/** WCAG contrast ratio between two luminances. */
export function contrastRatio(l1: number, l2: number): number {
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

export interface ParsedColour {
  r: number; // 0–1
  g: number;
  b: number;
  alpha: number; // 0–1
}

/** Parse any CSS colour string. Returns null for unresolvable values. */
export function parseColour(css: string): ParsedColour | null {
  if (!css || css === 'transparent' || css === 'initial' || css === 'inherit' || css === 'unset') {
    return null;
  }
  try {
    const parsed = parse(css);
    if (!parsed) return null;
    const rgb = toRgb(parsed);
    if (!rgb) return null;
    return {
      r: rgb.r ?? 0,
      g: rgb.g ?? 0,
      b: rgb.b ?? 0,
      alpha: rgb.alpha ?? 1,
    };
  } catch {
    return null;
  }
}

/**
 * Alpha-composite `fg` over `bg`, both with alpha.
 * Returns the resulting opaque RGB colour.
 */
export function alphaComposite(fg: ParsedColour, bg: ParsedColour): ParsedColour {
  const a = fg.alpha + bg.alpha * (1 - fg.alpha);
  if (a === 0) return { r: 0, g: 0, b: 0, alpha: 0 };
  return {
    r: (fg.r * fg.alpha + bg.r * bg.alpha * (1 - fg.alpha)) / a,
    g: (fg.g * fg.alpha + bg.g * bg.alpha * (1 - fg.alpha)) / a,
    b: (fg.b * fg.alpha + bg.b * bg.alpha * (1 - fg.alpha)) / a,
    alpha: a,
  };
}

/** White as a parsed colour. */
export const WHITE: ParsedColour = { r: 1, g: 1, b: 1, alpha: 1 };
/** Black as a parsed colour. */
export const BLACK: ParsedColour = { r: 0, g: 0, b: 0, alpha: 1 };

/**
 * Resolve the effective background colour of an element by walking its
 * ancestor chain, alpha-compositing semi-transparent backgrounds over white.
 *
 * Returns null when a background-image or gradient is encountered (unresolvable).
 */
export function resolveBackground(el: Element): ParsedColour | null {
  let composite: ParsedColour = WHITE;
  let node: Element | null = el;

  while (node) {
    const style = getComputedStyle(node);
    const bg = style.backgroundColor;
    const bgImage = style.backgroundImage;

    // Background images / gradients → unresolvable
    if (bgImage && bgImage !== 'none') return null;

    if (bg && bg !== 'transparent' && bg !== 'rgba(0, 0, 0, 0)') {
      const parsed = parseColour(bg);
      if (parsed) {
        if (parsed.alpha >= 1) {
          // Fully opaque — stop here
          return { ...parsed, alpha: 1 };
        }
        // Semi-transparent — composite and continue up
        composite = alphaComposite(parsed, composite);
      }
    }

    node = node.parentElement;
  }

  return composite;
}

/** Compute the WCAG contrast ratio between a foreground and resolved background. */
export function contrastForElement(el: Element): number | null {
  const style = getComputedStyle(el);
  const fgParsed = parseColour(style.color);
  if (!fgParsed) return null;

  const bgParsed = resolveBackground(el);
  // Fall back to white if unresolvable
  const bg = bgParsed ?? WHITE;

  // Composite fg alpha over bg
  const effectiveFg = fgParsed.alpha < 1
    ? alphaComposite(fgParsed, bg)
    : fgParsed;

  const fgL = relativeLuminance(effectiveFg.r, effectiveFg.g, effectiveFg.b);
  const bgL = relativeLuminance(bg.r, bg.g, bg.b);
  return contrastRatio(fgL, bgL);
}

/** Convert a ParsedColour to a CSS hex string. */
export function toHex(c: ParsedColour): string {
  const r = Math.round(Math.max(0, Math.min(1, c.r)) * 255);
  const g = Math.round(Math.max(0, Math.min(1, c.g)) * 255);
  const b = Math.round(Math.max(0, Math.min(1, c.b)) * 255);
  return formatHex({ mode: 'rgb', r: r / 255, g: g / 255, b: b / 255 }) ?? '#000000';
}

/** Is this element "large text" per WCAG (≥ 24px, or ≥ 18.66px bold)? */
export function isLargeText(el: Element): boolean {
  const style = getComputedStyle(el);
  const size = parseFloat(style.fontSize);
  const weight = parseInt(style.fontWeight, 10);
  return size >= 24 || (size >= 18.66 && weight >= 700);
}
