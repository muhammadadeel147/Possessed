/**
 * adjust.ts — fixContrast: find the minimum lightness adjustment in OKLCH
 * that brings the contrast ratio to at least `target`.
 *
 * Strategy:
 * 1. Convert fg to OKLCH.
 * 2. Binary-search lightness toward black or white, keeping hue and chroma
 *    (chroma is reduced only by gamut clamping).
 * 3. Prefer the direction that matches the background (dark text on light bg),
 *    but use the opposite direction when only that side can reach the target.
 * 4. If neither extreme reaches the target, return pure black or white,
 *    whichever gives the higher ratio.
 */

import { converter, clampChroma, formatHex } from 'culori';
import type { Oklch } from 'culori';
import { relativeLuminance, contrastRatio, parseColour, WHITE, BLACK } from './contrast-math';
import type { ParsedColour } from './contrast-math';

const toOklch = converter('oklch');
const toRgb = converter('rgb');

const MARGIN = 0.05;

function clampToRgb(oklch: Oklch): ParsedColour {
  const clamped = clampChroma(oklch, 'oklch') as Oklch;
  const rgb = toRgb(clamped);
  if (!rgb) return BLACK;
  return {
    r: Math.max(0, Math.min(1, rgb.r ?? 0)),
    g: Math.max(0, Math.min(1, rgb.g ?? 0)),
    b: Math.max(0, Math.min(1, rgb.b ?? 0)),
    alpha: 1,
  };
}

function contrast(fg: ParsedColour, bg: ParsedColour): number {
  return contrastRatio(
    relativeLuminance(fg.r, fg.g, fg.b),
    relativeLuminance(bg.r, bg.g, bg.b),
  );
}

function toHexFromParsed(c: ParsedColour): string {
  return (
    formatHex({
      mode: 'rgb',
      r: Math.max(0, Math.min(1, c.r)),
      g: Math.max(0, Math.min(1, c.g)),
      b: Math.max(0, Math.min(1, c.b)),
    }) ?? '#000000'
  );
}

/**
 * Binary-search lightness from `startL` toward `goalL` for the colour closest
 * to the original that meets `needed`. Returns null if even `goalL` fails.
 */
function searchToward(
  base: Oklch,
  startL: number,
  goalL: number,
  bg: ParsedColour,
  needed: number,
): ParsedColour | null {
  if (contrast(clampToRgb({ ...base, l: goalL }), bg) < needed) return null;

  let near = startL; // fails (or is the original)
  let far = goalL; // passes
  for (let i = 0; i < 24; i++) {
    const mid = (near + far) / 2;
    if (contrast(clampToRgb({ ...base, l: mid }), bg) >= needed) far = mid;
    else near = mid;
  }
  return clampToRgb({ ...base, l: far });
}

/**
 * fixContrast — adjust `fg` until contrast(fg, bg) ≥ target (+ small margin).
 * Returns a CSS hex string.
 */
export function fixContrast(fgCss: string, bgCss: string, target: number): string {
  const fgParsed = parseColour(fgCss);
  const bgParsed = parseColour(bgCss);
  if (!fgParsed || !bgParsed) return fgCss;

  // Already passing: leave untouched.
  if (contrast(fgParsed, bgParsed) >= target) return fgCss;

  const fgOklch = toOklch({ mode: 'rgb', r: fgParsed.r, g: fgParsed.g, b: fgParsed.b });
  if (!fgOklch) return fgCss;

  const needed = target + MARGIN;
  const startL = fgOklch.l ?? 0;
  const bgIsLight = relativeLuminance(bgParsed.r, bgParsed.g, bgParsed.b) > 0.179;

  const preferredGoal = bgIsLight ? 0 : 1;
  const otherGoal = bgIsLight ? 1 : 0;

  const result =
    searchToward(fgOklch, startL, preferredGoal, bgParsed, needed) ??
    searchToward(fgOklch, startL, otherGoal, bgParsed, needed);

  if (result && contrast(result, bgParsed) >= target) return toHexFromParsed(result);

  // Unreachable with the margin: try the bare target, then fall back to the best extreme.
  const bare =
    searchToward(fgOklch, startL, preferredGoal, bgParsed, target) ??
    searchToward(fgOklch, startL, otherGoal, bgParsed, target);
  if (bare) return toHexFromParsed(bare);

  return toHexFromParsed(contrast(BLACK, bgParsed) >= contrast(WHITE, bgParsed) ? BLACK : WHITE);
}
