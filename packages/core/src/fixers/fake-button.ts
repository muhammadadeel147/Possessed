/**
 * fake-button.ts — a clickable <div>/<span> with no role becomes a real
 * keyboard-operable button: role="button", tabindex="0", and an Enter/Space
 * handler that forwards to click().
 *
 * axe has no rule for this, so it is not tied to an axe rule id. Use
 * findFakeButtons() to discover candidates.
 */

import type { Fixer, FixResult, FixerContext } from './types';

const GENERIC_TAGS = new Set(['DIV', 'SPAN']);

/** Inside one of these, the element is already part of a real control. */
const INTERACTIVE_ANCESTOR =
  'a[href], button, summary, label, select, textarea, input, [role="button"], [role="link"], [role="menuitem"], [role="tab"], [role="option"], [tabindex]';

/** A pointer cursor that is only inherited from the parent does not make an element clickable. */
function ownPointer(el: Element): boolean {
  if (getComputedStyle(el).cursor !== 'pointer') return false;
  const parent = el.parentElement;
  return !parent || getComputedStyle(parent).cursor !== 'pointer';
}

/** Elements that look and act like buttons but are not. */
export function findFakeButtons(doc: Document): Element[] {
  const out: Element[] = [];
  for (const el of Array.from(doc.body.querySelectorAll('div, span'))) {
    if (el.closest('possessed-root')) continue;
    if (el.hasAttribute('role') || el.hasAttribute('tabindex')) continue;
    // Giving it a role here would nest one control inside another (axe nested-interactive).
    if (el.parentElement?.closest(INTERACTIVE_ANCESTOR)) continue;
    if (el.hasAttribute('onclick') || ownPointer(el)) {
      // Skip wrappers: only leaf-ish elements with their own text.
      if ((el.textContent ?? '').trim() && !el.querySelector('a, button, input, select')) {
        out.push(el);
      }
    }
  }
  return out;
}

export const FakeButtonFixer: Fixer = {
  id: 'fake-button',
  handles: ['fake-button'],

  canFix(node: Element): boolean {
    return (
      GENERIC_TAGS.has(node.tagName) &&
      !node.hasAttribute('role') &&
      !node.hasAttribute('tabindex')
    );
  },

  async fix(node: Element, ctx: FixerContext): Promise<FixResult> {
    const el = node as HTMLElement;
    const before = el.outerHTML.slice(0, 2000);
    const hhId = el.getAttribute('data-hh-id') ?? undefined;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        el.click();
      }
    };

    el.setAttribute('role', 'button');
    el.setAttribute('tabindex', '0');
    el.addEventListener('keydown', onKeyDown);

    return {
      ruleId: ctx.ruleId ?? 'fake-button',
      selector: el.tagName.toLowerCase() + (el.id ? `#${el.id}` : ''),
      ...(hhId !== undefined ? { hhId } : {}),
      before,
      after: el.outerHTML.slice(0, 2000),
      source: 'rule',
      needsReview: true,
      note: 'A clickable element was given button semantics. Prefer a native <button>.',
      undo() {
        el.removeAttribute('role');
        el.removeAttribute('tabindex');
        el.removeEventListener('keydown', onKeyDown);
      },
    };
  },
};
