/**
 * Dev-only window.__possessed hook for Haunted Hollow.
 * Used by Playwright tests and by scripts/generate-prebaked.ts.
 */

import {
  applyRuleFixers,
  buildElementRequest,
  buildImageRequest,
  CloudProvider,
  createDefaultFixerRegistry,
  createPossession,
  exportJson,
  exportMarkdown,
  MemoryCache,
  PrebakedProvider,
  prepareImage,
  TieredAi,
} from '@possessed/core';

export interface PrebakeRequest {
  key: string;
  kind: 'image' | 'name';
  imageBase64?: string;
  html?: string;
  context: string;
}

function filename(src: string): string {
  return decodeURIComponent(new URL(src, location.href).pathname.split('/').pop() ?? '');
}

async function collectPrebakeRequests(): Promise<PrebakeRequest[]> {
  const out: PrebakeRequest[] = [];
  for (const el of Array.from(document.querySelectorAll('[data-hh-id]'))) {
    const id = el.getAttribute('data-hh-id')!;
    if (el.tagName === 'IMG') {
      const req = buildImageRequest(el, (src) => prepareImage(src));
      const image = await req.getImage();
      const key = id === 'product-detail-img' ? `${id}|${filename(req.src)}` : id;
      out.push({ key, kind: 'image', context: req.context, ...(image ? { imageBase64: image.base64 } : {}) });
    } else if (el.tagName === 'BUTTON' || el.tagName === 'A') {
      // Only controls without a real text name.
      if ((el.textContent ?? '').trim().length > 2) continue;
      const req = buildElementRequest(el);
      out.push({ key: id, kind: 'name', html: req.html, context: req.context });
    }
  }
  return out;
}

export function installDevHook(): void {
  const prebaked = PrebakedProvider.fromUrl('/prebaked/haunted-hollow.json');

  const hook = {
    applyRuleFixers: () => applyRuleFixers(document),
    /** Rule fixers plus AI fixers. Prebaked only, unless a cloud endpoint is given (e.g. '/api'). */
    applyAllFixers: (options: { endpoint?: string; usePrebaked?: boolean } = {}) => {
      const providers = [
        ...(options.usePrebaked === false ? [] : [prebaked]),
        ...(options.endpoint ? [new CloudProvider({ endpoint: options.endpoint })] : []),
      ];
      const ai = new TieredAi({ providers, cache: new MemoryCache() });
      return applyRuleFixers(document, createDefaultFixerRegistry({ ai: { ai } }));
    },
    collectPrebakeRequests,
    /** Full exorcism (audit → ordered fixes → re-audits → Grimoire). Prebaked + heuristic unless an endpoint is given. */
    ritual: async (options: { pacingMs?: number; endpoint?: string; usePrebaked?: boolean } = {}) => {
      const providers = [
        ...(options.usePrebaked === false ? [] : [prebaked]),
        ...(options.endpoint ? [new CloudProvider({ endpoint: options.endpoint })] : []),
      ];
      const ai = new TieredAi({ providers, cache: new MemoryCache() });
      const possession = createPossession(document, { calmMode: true });
      try {
        await possession.audit();
        const { summary, grimoire } = await possession
          .ritual({ fixers: createDefaultFixerRegistry({ ai: { ai } }), pacingMs: options.pacingMs ?? 0, follow: false })
          .run();
        return { summary, stats: grimoire.stats, markdown: exportMarkdown(grimoire), json: exportJson(grimoire) };
      } finally {
        possession.destroy();
      }
    },
  };

  (window as unknown as { __possessed?: typeof hook }).__possessed = hook;
}
