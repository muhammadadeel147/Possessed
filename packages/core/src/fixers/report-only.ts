/**
 * report-only.ts — fixer for rules we don't auto-fix.
 *
 * Covers: heading-order, region, landmark-*, and any unknown rule.
 * Makes no DOM changes; returns a FixResult with helpful guidance.
 */

import type { Fixer, FixResult, FixerContext } from './types';

const WCAG_LINKS: Record<string, string> = {
  'heading-order':  'https://www.w3.org/WAI/WCAG21/Techniques/general/G141',
  'region':         'https://www.w3.org/WAI/WCAG21/Techniques/aria/ARIA11',
  'bypass':         'https://www.w3.org/WAI/WCAG21/Techniques/general/G1',
  'skip-link':      'https://www.w3.org/WAI/WCAG21/Techniques/general/G1',
};

function getNote(ruleId: string): string {
  const link = WCAG_LINKS[ruleId] ?? `https://dequeuniversity.com/rules/axe/4.9/${ruleId}`;
  const notes: Record<string, string> = {
    'heading-order':  'Heading levels should not skip. Ensure headings form a logical hierarchy (h1 → h2 → h3). This requires restructuring your HTML. See: ' + link,
    'region':         'All page content should be contained within landmarks (main, nav, aside, footer, header). Wrap content in appropriate semantic elements. See: ' + link,
    'bypass':         'Pages should provide a way to skip repetitive content. Add a "Skip to main content" link before the navigation. See: ' + link,
    'skip-link':      'Skip links must be focusable and functional. Ensure the skip link\'s href target exists. See: ' + link,
  };
  return notes[ruleId] ?? `This violation requires manual review. See: https://dequeuniversity.com/rules/axe/4.9/${ruleId}`;
}

export const ReportOnlyFixer: Fixer = {
  id: 'report-only',
  handles: [
    'heading-order', 'region',
    'landmark-complementary-is-top-level',
    'landmark-contentinfo-is-top-level',
    'landmark-main-is-top-level',
    'landmark-no-duplicate-banner',
    'landmark-no-duplicate-contentinfo',
    'landmark-no-duplicate-main',
    'landmark-one-main',
    'landmark-unique',
    'bypass', 'skip-link',
  ],

  canFix(_node: Element): boolean {
    return true; // always "can fix" in the sense that we always produce a report
  },

  async fix(node: Element, ctx: FixerContext): Promise<FixResult> {
    const before = node.outerHTML.slice(0, 2000);
    const hhId = node.getAttribute('data-hh-id') ?? undefined;
    const ruleId = ctx.ruleId ?? 'region';

    return {
      ruleId,
      selector: node.tagName.toLowerCase() + (node.id ? `#${node.id}` : ''),
      ...(hhId !== undefined ? { hhId } : {}),
      before,
      after: before, // no change
      source: 'rule',
      needsReview: true,
      note: getNote(ruleId),
      undo() { /* no-op — nothing was changed */ },
    };
  },
};
