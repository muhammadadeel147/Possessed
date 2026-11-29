/**
 * defaults.ts — the default fixer registry and a runner that audits a document
 * and applies every applicable fixer.
 */

import { runAudit } from '../audit/axe';
import { FixerRegistry } from './registry';
import { ContrastFixer } from './contrast';
import { FormLabelFixer } from './form-label';
import { HtmlLangFixer } from './html-lang';
import { TargetSizeFixer } from './target-size';
import { ReportOnlyFixer } from './report-only';
import { FakeButtonFixer, findFakeButtons } from './fake-button';
import { createAccessibleNameFixer, createImageAltFixer } from './ai-fixers';
import type { AiFixerOptions } from './ai-fixers';
import type { FixResult } from './types';

export interface RegistryOptions {
  /** When set, the image-alt and accessible-name fixers are registered. */
  ai?: AiFixerOptions;
}

export function createDefaultFixerRegistry(options: RegistryOptions = {}): FixerRegistry {
  const registry = new FixerRegistry();
  registry.register(ContrastFixer);
  registry.register(FormLabelFixer);
  registry.register(HtmlLangFixer);
  registry.register(TargetSizeFixer);
  registry.register(FakeButtonFixer);
  if (options.ai) {
    registry.register(createImageAltFixer(options.ai));
    registry.register(createAccessibleNameFixer(options.ai));
  }
  registry.register(ReportOnlyFixer);
  return registry;
}

/** Audit the document and apply every fixer once. Returns all results. */
export async function applyRuleFixers(
  doc: Document,
  registry: FixerRegistry = createDefaultFixerRegistry(),
): Promise<FixResult[]> {
  const results: FixResult[] = [];
  const { violations } = await runAudit(doc);

  // Images first: an image's new alt often names the link around it.
  const ordered = [...violations].sort((a, b) => Number(b.id === 'image-alt') - Number(a.id === 'image-alt'));

  for (const v of ordered) {
    for (const n of v.nodes) {
      if (!n.target) continue;
      // A link fixed indirectly (its image now has alt) needs no aria-label.
      if (v.id === 'link-name' && n.target.querySelector('img[alt]:not([alt=""])')) continue;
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
