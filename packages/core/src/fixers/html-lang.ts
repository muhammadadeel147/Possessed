/**
 * html-lang.ts — fixer for `html-has-lang` and `valid-lang` violations.
 *
 * Uses the Chrome LanguageDetector API when available; falls back to 'en'.
 * needsReview: always true (automated language detection needs verification).
 */

import type { Fixer, FixResult, FixerContext } from './types';

interface LanguageDetector {
  detect(text: string): Promise<{ detectedLanguage: string; confidence: number }[]>;
}

declare const LanguageDetector: {
  availability(): Promise<string>;
  create(): Promise<LanguageDetector>;
} | undefined;

async function detectLanguage(doc: Document): Promise<string> {
  try {
    // Chrome LanguageDetector API (Origin Trial / built-in)
    if (typeof LanguageDetector !== 'undefined') {
      const availability = await LanguageDetector.availability();
      if (availability === 'available') {
        const detector = await LanguageDetector.create();
        const text = doc.body?.textContent?.slice(0, 1000) ?? '';
        const results = await detector.detect(text);
        const best = results[0];
        if (best && best.confidence > 0.5) return best.detectedLanguage;
      }
    }
  } catch {
    // fall through
  }
  return 'en';
}

export const HtmlLangFixer: Fixer = {
  id: 'html-lang',
  handles: ['html-has-lang', 'valid-lang'],

  canFix(node: Element): boolean {
    return node.tagName === 'HTML';
  },

  async fix(node: Element, ctx: FixerContext): Promise<FixResult> {
    const before = node.outerHTML.slice(0, 2000);
    const previousLang = node.getAttribute('lang');

    const lang = await detectLanguage(ctx.doc);
    node.setAttribute('lang', lang);

    const after = node.outerHTML.slice(0, 2000);

    return {
      ruleId: 'html-has-lang',
      selector: 'html',
      before,
      after,
      source: 'rule',
      needsReview: true,
      note: `Language set to "${lang}" by automated detection — verify this is correct.`,
      undo() {
        if (previousLang !== null) {
          node.setAttribute('lang', previousLang);
        } else {
          node.removeAttribute('lang');
        }
      },
    };
  },
};
