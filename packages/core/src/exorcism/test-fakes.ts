/**
 * Fakes for exorcism tests: an "audit" that reads data-bad-<rule> attributes
 * from the DOM, and fixers that clear them (with exact undo).
 */

import type { AuditResult, Violation } from '../audit/axe';
import { FixerRegistry } from '../fixers/registry';
import type { Fixer } from '../fixers/types';

export type FakeImpact = Violation['impact'];

export function fakeAudit(doc: Document, rules: Record<string, FakeImpact>): AuditResult {
  const violations: Violation[] = [];
  for (const [rule, impact] of Object.entries(rules)) {
    const sel = `[data-bad-${rule}]:not([data-bad-${rule}="fixed"])`;
    const nodes = Array.from(doc.querySelectorAll(sel)).map((el) => ({
      selector: el.id ? `#${el.id}` : el.tagName.toLowerCase(),
      html: el.outerHTML,
      target: el,
    }));
    if (nodes.length) {
      violations.push({
        id: rule, impact, description: `${rule} problem`, helpUrl: `https://help.test/${rule}`,
        wcag: ['1.1.1'], nodes, lesserHaunting: false,
      });
    }
  }
  return { violations, duration: 0, url: doc.URL };
}

export interface FakeFixerOptions {
  /** Attribute the fix writes, so two fixes can touch the same attribute. */
  attr?: string;
  value?: string;
  fail?: boolean;
  onFix?: (el: Element) => void;
}

export function fakeFixer(rule: string, opts: FakeFixerOptions = {}): Fixer {
  return {
    id: `fake-${rule}`,
    handles: [rule],
    canFix: () => true,
    async fix(el, ctx) {
      if (opts.fail) throw new Error(`cannot fix ${rule}`);
      opts.onFix?.(el);
      const before = el.outerHTML;
      const names = [`data-bad-${rule}`, ...(opts.attr ? [opts.attr] : [])];
      const saved = names.map((n) => [n, el.getAttribute(n)] as const);
      // Change, never remove, an existing attribute: removing and re-adding it on
      // undo would move it to the end of the tag (found by the property test).
      el.setAttribute(`data-bad-${rule}`, 'fixed');
      if (opts.attr) el.setAttribute(opts.attr, opts.value ?? rule);
      return {
        ruleId: ctx.ruleId ?? rule,
        selector: el.id ? `#${el.id}` : el.tagName.toLowerCase(),
        before,
        after: el.outerHTML,
        source: 'rule',
        needsReview: false,
        undo() {
          for (const [n, v] of saved) {
            if (v === null) el.removeAttribute(n);
            else el.setAttribute(n, v);
          }
        },
      };
    },
  };
}

export function registryOf(...fixers: Fixer[]): FixerRegistry {
  const r = new FixerRegistry();
  for (const f of fixers) r.register(f);
  return r;
}
