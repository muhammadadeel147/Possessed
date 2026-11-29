/**
 * defaults.ts — the default rule-based fixer registry and a runner that
 * audits a document and applies every applicable fixer.
 */

import { runAudit } from '../audit/axe';
import { FixerRegistry } from './registry';
import { ContrastFixer } from './contrast';
import { FormLabelFixer } from './form-label';
import { HtmlLangFixer } from './html-lang';
import { TargetSizeFixer } from './target-size';
import { ReportOnlyFixer } from './report-only';
import { FakeButtonFixer, findFakeButtons } from './fake-button';
import type { FixResult } from './types';

export function createDefaultFixerRegistry(): FixerRegistry {
  const registry = new FixerRegistry();
  registry.register(ContrastFixer);
  registry.register(FormLabelFixer);
  registry.register(HtmlLangFixer);
  registry.register(TargetSizeFixer);
  registry.register(FakeButtonFixer);
  registry.register(ReportOnlyFixer);
  return registry;
}

/** Audit the document and apply every rule fixer once. Returns all results. */
export async function applyRuleFixers(
  doc: Document,
  registry: FixerRegistry = createDefaultFixerRegistry(),
): Promise<FixResult[]> {
  const results: FixResult[] = [];
  const { violations } = await runAudit(doc);

  for (const v of violations) {
    for (const n of v.nodes) {
      if (!n.target) continue;
      const fixed = await registry.tryFix(v.id, n.target, { doc });
      if (fixed) results.push(fixed);
    }
  }

  for (const el of findFakeButtons(doc)) {
    const fixed = await registry.tryFix('fake-button', el, { doc });
    if (fixed) results.push(fixed);
  }

  return results;
}
