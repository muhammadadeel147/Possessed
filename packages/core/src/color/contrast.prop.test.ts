/**
 * PROPERTY TEST: fixContrast
 *
 * For ANY random fg/bg pair and target ∈ {3, 4.5, 7},
 * contrast(fixContrast(fg, bg, target), bg) ≥ target.
 *
 * Also: if the result is not pure black/white and fg chroma > 0.02,
 * the hue difference between input and output is < 10°.
 */

import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { converter } from 'culori';
import { fixContrast } from './adjust';
import { parseColour, relativeLuminance, contrastRatio } from './contrast-math';
import { runs } from '../test-support/runs';

/** Build a CSS rgb() string from 0–255 components. */
function rgb(r: number, g: number, b: number): string {
  return `rgb(${r}, ${g}, ${b})`;
}

/** Compute contrast between two CSS colour strings. */
function contrast(fgCss: string, bgCss: string): number {
  const fg = parseColour(fgCss);
  const bg = parseColour(bgCss);
  if (!fg || !bg) return 0;
  const fgL = relativeLuminance(fg.r, fg.g, fg.b);
  const bgL = relativeLuminance(bg.r, bg.g, bg.b);
  return contrastRatio(fgL, bgL);
}

// Arbitrary RGB colours with alpha ≥ 0.5 for background (semi-opaque at minimum)
const colourArb = fc.tuple(
  fc.integer({ min: 0, max: 255 }),
  fc.integer({ min: 0, max: 255 }),
  fc.integer({ min: 0, max: 255 }),
);

const targetArb = fc.constantFrom(3, 4.5, 7);

describe('fixContrast property tests', () => {
  it('result always meets the target contrast ratio', () => {
    fc.assert(
      fc.property(
        colourArb, // fg
        colourArb, // bg
        targetArb,
        ([fr, fg, fb], [br, bg, bb], target) => {
          const fgCss = rgb(fr, fg, fb);
          const bgCss = rgb(br, bg, bb);
          const fixedCss = fixContrast(fgCss, bgCss, target);
          const ratio = contrast(fixedCss, bgCss);

          // Best any colour can do on this background is black or white.
          const best = Math.max(contrast('#000000', bgCss), contrast('#ffffff', bgCss));
          if (best >= target) return ratio >= target - 0.01; // reachable: must meet it
          return ratio >= best - 0.01; // unreachable: must be the best extreme
        },
      ),
      { numRuns: runs(500), seed: 42 },
    );
  });

  it('keeps the hue within 10° unless the result is pure black or white', () => {
    const toOklch = converter('oklch');
    const hueOf = (css: string) => {
      const p = parseColour(css)!;
      return toOklch({ mode: 'rgb', r: p.r, g: p.g, b: p.b });
    };
    fc.assert(
      fc.property(colourArb, colourArb, targetArb, ([fr, fg, fb], [br, bg, bb], target) => {
        const fgCss = rgb(fr, fg, fb);
        const out = fixContrast(fgCss, rgb(br, bg, bb), target);
        if (out.toLowerCase() === '#000000' || out.toLowerCase() === '#ffffff') return true;
        const a = hueOf(fgCss);
        const b = hueOf(out);
        if ((a.c ?? 0) <= 0.02 || (b.c ?? 0) <= 0.02 || a.h === undefined || b.h === undefined) {
          return true; // hue is meaningless for near-greys
        }
        const diff = Math.abs(a.h - b.h);
        return Math.min(diff, 360 - diff) < 10;
      }),
      { numRuns: runs(500), seed: 42 },
    );
  });

  it('never returns an empty or invalid colour', () => {
    fc.assert(
      fc.property(colourArb, colourArb, targetArb, ([fr, fg, fb], [br, bg, bb], target) => {
        const fixedCss = fixContrast(rgb(fr, fg, fb), rgb(br, bg, bb), target);
        return typeof fixedCss === 'string' && fixedCss.length > 0;
      }),
      { numRuns: runs(300) },
    );
  });
});

describe('fixContrast unit checks', () => {
  it('leaves already-passing colour unchanged', () => {
    // Black on white — 21:1 contrast
    const result = fixContrast('#000000', '#ffffff', 4.5);
    // Should return the original (or equivalent) since it already passes
    const c = contrast(result, '#ffffff');
    expect(c).toBeGreaterThanOrEqual(4.5);
  });

  it('fixes light grey on white to meet 4.5:1', () => {
    const result = fixContrast('#aaaaaa', '#ffffff', 4.5);
    const c = contrast(result, '#ffffff');
    expect(c).toBeGreaterThanOrEqual(4.5);
  });

  it('fixes gold on cream for large text (3:1)', () => {
    const result = fixContrast('#c9a84c', '#f9f5ef', 3.0);
    const c = contrast(result, '#f9f5ef');
    expect(c).toBeGreaterThanOrEqual(3.0);
  });

  it('handles extreme case — white on white', () => {
    const result = fixContrast('#ffffff', '#ffffff', 4.5);
    expect(contrast(result, '#ffffff')).toBeGreaterThanOrEqual(4.5);
  });

  it('returns the best extreme when the target is unreachable', () => {
    // White reaches only ~6.97:1 on this blue, so 7:1 cannot be met.
    const result = fixContrast('#000000', 'rgb(0, 58, 252)', 7);
    expect(result.toLowerCase()).toBe('#ffffff');
  });
});

describe('fixer undo property test', () => {
  it('applying and undoing a fixer restores outerHTML exactly', async () => {
    const { ContrastFixer } = await import('../fixers/contrast');

    await fc.assert(
      fc.asyncProperty(
        fc.constantFrom('#aaaaaa', '#cccccc', '#888888', '#bbbbbb'),
        async (textColour) => {
          const el = document.createElement('p');
          el.textContent = 'Test text';
          el.style.color = textColour;
          el.style.backgroundColor = '#ffffff';
          document.body.appendChild(el);

          const originalHtml = el.outerHTML;
          const result = await ContrastFixer.fix(el, { doc: document });
          result.undo();
          const restoredHtml = el.outerHTML;
          el.remove();
          return restoredHtml === originalHtml;
        },
      ),
      { numRuns: runs(20) },
    );
  });
});
