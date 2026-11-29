/**
 * form-label.ts — fixer for `label` and `select-name` violations.
 *
 * Strategy:
 * 1. Use placeholder → humanise it → aria-label
 * 2. Use name/id attribute → humanise it → aria-label
 * 3. Use nearby visible text → aria-label
 * needsReview: true when derived from name/id only.
 */

import type { Fixer, FixResult, FixerContext } from './types';

function humanise(str: string): string {
  return str
    .replace(/[-_]/g, ' ')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/\b\w/g, (c) => c.toUpperCase())
    .trim();
}

function snapshotHtml(el: Element): string {
  return el.outerHTML.slice(0, 2000);
}

function getCssSelector(el: Element): string {
  if (el.id) return `#${CSS.escape(el.id)}`;
  return el.tagName.toLowerCase();
}

function deriveName(node: Element): { name: string; needsReview: boolean } | null {
  // 1. placeholder
  const placeholder = node.getAttribute('placeholder');
  if (placeholder?.trim()) {
    return { name: placeholder.trim(), needsReview: false };
  }

  // 2. aria-label already set? (shouldn't be here, but guard anyway)
  const existing = node.getAttribute('aria-label');
  if (existing?.trim()) return null; // already named

  // 3. name or id attribute
  const nameAttr = node.getAttribute('name') ?? node.getAttribute('id') ?? '';
  if (nameAttr.trim()) {
    return { name: humanise(nameAttr), needsReview: true };
  }

  // 4. nearby text: look at previous sibling text nodes and parent label
  const parent = node.parentElement;
  if (parent?.tagName === 'LABEL') {
    const labelText = parent.textContent?.trim();
    if (labelText) return { name: labelText, needsReview: false };
  }

  const prev = node.previousSibling;
  if (prev?.nodeType === Node.TEXT_NODE) {
    const text = prev.textContent?.trim();
    if (text) return { name: text, needsReview: false };
  }

  return null;
}

export const FormLabelFixer: Fixer = {
  id: 'form-label',
  handles: ['label', 'select-name'],

  canFix(node: Element): boolean {
    const tag = node.tagName;
    return ['INPUT', 'SELECT', 'TEXTAREA'].includes(tag);
  },

  async fix(node: Element, ctx: FixerContext): Promise<FixResult> {
    const before = snapshotHtml(node);
    const hhId = node.getAttribute('data-hh-id') ?? undefined;
    const derived = deriveName(node);

    const name = derived?.name ?? 'Field';
    const needsReview = derived?.needsReview ?? true;

    const previousAriaLabel = node.getAttribute('aria-label');
    node.setAttribute('aria-label', name);

    const after = snapshotHtml(node);

    return {
      ruleId: ctx.ruleId ?? 'label',
      selector: getCssSelector(node),
      ...(hhId !== undefined ? { hhId } : {}),
      before,
      after,
      source: 'rule',
      needsReview,
      ...(needsReview
        ? { note: 'Label derived from name/id attribute — verify it describes the field correctly.' }
        : {}),
      undo() {
        if (previousAriaLabel !== null) {
          node.setAttribute('aria-label', previousAriaLabel);
        } else {
          node.removeAttribute('aria-label');
        }
      },
    };
  },
};
