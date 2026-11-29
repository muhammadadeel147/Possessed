/**
 * target-size.ts — fixer for `target-size` violations (WCAG 2.5.8).
 *
 * Sets min-width / min-height to 24px and adds padding to reach it
 * without breaking layout. Records originals for undo.
 */

import type { Fixer, FixResult, FixerContext } from './types';

const MIN_SIZE = 24;

function snapshotHtml(el: Element): string {
  return el.outerHTML.slice(0, 2000);
}

function getCssSelector(el: Element): string {
  if (el.id) return `#${CSS.escape(el.id)}`;
  return el.tagName.toLowerCase();
}

export const TargetSizeFixer: Fixer = {
  id: 'target-size',
  handles: ['target-size'],

  canFix(node: Element): boolean {
    return node instanceof HTMLElement;
  },

  async fix(node: Element, _ctx: FixerContext): Promise<FixResult> {
    const el = node as HTMLElement;
    const before = snapshotHtml(el);
    const hhId = el.getAttribute('data-hh-id') ?? undefined;

    const rect = el.getBoundingClientRect();
    // Restore the exact original attribute text (not a reserialised copy).
    const originalStyleAttr = el.getAttribute('style');

    // Apply minimum size
    el.style.minWidth = `${MIN_SIZE}px`;
    el.style.minHeight = `${MIN_SIZE}px`;

    // If the element is currently too small in both dimensions,
    // add padding and centering to avoid layout breakage
    if (rect.width < MIN_SIZE || rect.height < MIN_SIZE) {
      el.style.display = 'inline-flex';
      el.style.alignItems = 'center';
      el.style.justifyContent = 'center';

      if (rect.width < MIN_SIZE) {
        const pad = Math.ceil((MIN_SIZE - rect.width) / 2);
        el.style.paddingLeft = `${pad}px`;
        el.style.paddingRight = `${pad}px`;
      }
      if (rect.height < MIN_SIZE) {
        const pad = Math.ceil((MIN_SIZE - rect.height) / 2);
        el.style.paddingTop = `${pad}px`;
        el.style.paddingBottom = `${pad}px`;
      }
    }

    const after = snapshotHtml(el);

    return {
      ruleId: 'target-size',
      selector: getCssSelector(el),
      ...(hhId !== undefined ? { hhId } : {}),
      before,
      after,
      source: 'rule',
      needsReview: false,
      undo() {
        if (originalStyleAttr === null) el.removeAttribute('style');
        else el.setAttribute('style', originalStyleAttr);
      },
    };
  },
};
