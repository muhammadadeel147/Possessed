/**
 * contrast.ts — fixer for color-contrast violations.
 *
 * Target: 4.5:1 normal text, 3.0:1 large text (≥ 24px or ≥ 18.66px bold).
 * Sets an inline `color` with !important. Records previous value for undo.
 */

import type { Fixer, FixResult, FixerContext } from './types';
import { isLargeText, resolveBackground, toHex } from '../color/contrast-math';
import { fixContrast } from '../color/adjust';

function snapshotHtml(el: Element): string {
  return el.outerHTML.slice(0, 2000);
}

export const ContrastFixer: Fixer = {
  id: 'contrast',
  handles: ['color-contrast', 'color-contrast-enhanced'],

  canFix(node: Element): boolean {
    const style = getComputedStyle(node);
    return !!(style.color && style.color !== 'transparent');
  },

  async fix(node: Element, ctx: FixerContext): Promise<FixResult> {
    const style = getComputedStyle(node);
    const fgCss = style.color;
    const before = snapshotHtml(node);
    const hhId = node.getAttribute('data-hh-id') ?? undefined;

    const bg = resolveBackground(node);
    const bgCss = bg ? toHex(bg) : '#ffffff';

    const target = isLargeText(node) ? 3.0 : 4.5;
    const fixedCss = fixContrast(fgCss, bgCss, target);

    // Check whether background is resolvable (images / gradients → needsReview)
    const bgUnresolvable = bg === null;
    const originalStyleAttr = node.getAttribute('style');

    // Apply the fix
    (node as HTMLElement).style.setProperty('color', fixedCss, 'important');

    const after = snapshotHtml(node);

    return {
      ruleId: ctx.ruleId ?? 'color-contrast',
      selector: getCssSelector(node),
      ...(hhId !== undefined ? { hhId } : {}),
      before,
      after,
      source: 'rule',
      needsReview: bgUnresolvable,
      ...(bgUnresolvable ? { note: 'Background image or gradient detected — verify contrast manually.' } : {}),
      undo() {
        if (originalStyleAttr === null) node.removeAttribute('style');
        else node.setAttribute('style', originalStyleAttr);
      },
    };
  },
};

function getCssSelector(el: Element): string {
  if (el.id) return `#${CSS.escape(el.id)}`;
  const tag = el.tagName.toLowerCase();
  const cls = Array.from(el.classList)
    .slice(0, 2)
    .map((c) => `.${CSS.escape(c)}`)
    .join('');
  return `${tag}${cls}`;
}
