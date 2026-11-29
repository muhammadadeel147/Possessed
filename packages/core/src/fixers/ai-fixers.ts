/**
 * ai-fixers.ts — fixers that need TieredAi:
 * - image alt text: image-alt, role-img-alt, input-image-alt
 * - accessible names: button-name, link-name, input-button-name,
 *   aria-command-name, aria-input-field-name
 *
 * Every result is flagged needsReview: AI and heuristic output always needs a human.
 */

import type { Fixer, FixResult, FixerContext, FixSource } from './types';
import type { TieredAi } from '../ai/describe';
import type { PreparedImage } from '../ai/types';
import { prepareImage } from '../ai/image-prep';
import { buildElementRequest, buildImageRequest } from './ai-context';

export interface AiFixerOptions {
  ai: TieredAi;
  /** Override image preparation (tests, or the extension's privileged fetch). */
  prepare?: (src: string) => Promise<PreparedImage | null>;
}

/** Snapshot attributes so undo restores them exactly. */
function snapshotAttrs(el: Element, names: string[]): () => void {
  const saved = names.map((n) => [n, el.getAttribute(n)] as const);
  return () => {
    for (const [n, v] of saved) {
      if (v === null) el.removeAttribute(n);
      else el.setAttribute(n, v);
    }
  };
}

function selectorFor(el: Element): string {
  if (el.id) return `#${CSS.escape(el.id)}`;
  const hh = el.getAttribute('data-hh-id');
  if (hh) return `[data-hh-id="${hh}"]`;
  return el.tagName.toLowerCase();
}

function base(el: Element, ruleId: string, before: string, source: FixSource, undo: () => void, note: string): FixResult {
  const hhId = el.getAttribute('data-hh-id');
  return {
    ruleId,
    selector: selectorFor(el),
    ...(hhId !== null ? { hhId } : {}),
    before,
    after: el.outerHTML.slice(0, 2000),
    source,
    needsReview: true,
    note,
    undo,
  };
}

const SOURCE_NOTE: Record<FixSource, string> = {
  prebaked: 'Prebaked answer reviewed for the demo store.',
  'on-device': 'Written by on-device AI. Check it describes the purpose.',
  cloud: 'Written by cloud AI. Check it describes the purpose.',
  heuristic: 'Guessed from filenames, icons and nearby text. Needs a human.',
  rule: '',
};

export function createImageAltFixer(options: AiFixerOptions): Fixer {
  const prepare = options.prepare ?? ((src: string) => prepareImage(src));
  return {
    id: 'image-alt',
    handles: ['image-alt', 'role-img-alt', 'input-image-alt'],

    canFix(node: Element): boolean {
      return node.tagName === 'IMG' || node.tagName === 'INPUT' || node.getAttribute('role') === 'img' ||
        node.tagName === 'svg' || node.tagName === 'SVG';
    },

    async fix(node: Element, ctx: FixerContext): Promise<FixResult> {
      const before = node.outerHTML.slice(0, 2000);
      const answer = await options.ai.describeImage(buildImageRequest(node, prepare));
      const isImg = node.tagName === 'IMG' || node.tagName === 'INPUT';
      const undo = snapshotAttrs(node, ['alt', 'aria-label', 'aria-hidden']);

      if (answer.decorative && node.tagName === 'IMG') {
        node.setAttribute('alt', '');
      } else if (answer.decorative) {
        node.setAttribute('aria-hidden', 'true');
      } else if (isImg) {
        node.setAttribute('alt', answer.text);
      } else {
        node.setAttribute('aria-label', answer.text);
      }

      const what = answer.decorative ? 'Marked decorative' : `Described: "${answer.text}"`;
      return base(node, ctx.ruleId ?? 'image-alt', before, answer.source, undo, `${what}. ${SOURCE_NOTE[answer.source]}`);
    },
  };
}

export function createAccessibleNameFixer(options: AiFixerOptions): Fixer {
  return {
    id: 'accessible-name',
    handles: ['button-name', 'link-name', 'input-button-name', 'aria-command-name', 'aria-input-field-name'],

    canFix(node: Element): boolean {
      return node instanceof Element;
    },

    async fix(node: Element, ctx: FixerContext): Promise<FixResult> {
      const before = node.outerHTML.slice(0, 2000);
      const answer = await options.ai.nameElement(buildElementRequest(node));
      const isInputButton = node.tagName === 'INPUT' && /^(button|submit|reset)$/i.test((node as HTMLInputElement).type);
      const attr = isInputButton ? 'value' : 'aria-label';
      const undo = snapshotAttrs(node, [attr]);
      node.setAttribute(attr, answer.text);
      return base(node, ctx.ruleId ?? 'button-name', before, answer.source, undo,
        `Named: "${answer.text}". ${SOURCE_NOTE[answer.source]}`);
    },
  };
}
