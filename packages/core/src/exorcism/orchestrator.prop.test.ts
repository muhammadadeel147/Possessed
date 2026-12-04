/**
 * PROPERTY TEST: undoAll restores the document exactly.
 *
 * Random DOM (elements carrying random subsets of problems, some sharing one
 * attribute so fixes overlap), random fixers (some fail), random cancel point.
 * After run() and undoAll(), documentElement.outerHTML equals the original.
 */

import { describe, it } from 'vitest';
import * as fc from 'fast-check';
import { Window } from 'happy-dom';
import { Exorcism } from './orchestrator';
import { EventBus } from './events';
import { fakeAudit, fakeFixer, registryOf } from './test-fakes';
import { runs } from '../test-support/runs';

const RULES = ['image-alt', 'button-name', 'color-contrast', 'target-size'] as const;
const IMPACT = { 'image-alt': 'critical', 'button-name': 'critical', 'color-contrast': 'serious', 'target-size': 'serious' } as const;

const elementArb = fc.record({
  tag: fc.constantFrom('p', 'button', 'img', 'a', 'span'),
  problems: fc.subarray([...RULES]),
  title: fc.option(fc.constantFrom('old', 'x', ''), { nil: undefined }),
});

const fixerArb = fc.record({
  // Several fixers writing "title" makes overlapping changes that only reverse-order undo can unwind.
  attr: fc.constantFrom(undefined, 'title', 'aria-label'),
  value: fc.string({ maxLength: 6 }),
  fail: fc.boolean().map((b) => b && Math.random() < 0.5),
});

describe('Exorcism undoAll property', () => {
  it('restores documentElement.outerHTML for any fix sequence and cancel point', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.array(elementArb, { minLength: 1, maxLength: 12 }),
        fc.tuple(fixerArb, fixerArb, fixerArb, fixerArb),
        fc.option(fc.integer({ min: 0, max: 15 }), { nil: undefined }),
        async (elements, fixerSpecs, cancelAfter) => {
          const doc = new Window().document as unknown as Document;
          doc.body.innerHTML = elements
            .map((e, i) => {
              const attrs = [`id="e${i}"`, ...e.problems.map((p) => `data-bad-${p}`), e.title !== undefined ? `title="${e.title}"` : '']
                .filter(Boolean).join(' ');
              return e.tag === 'img' ? `<img ${attrs}>` : `<${e.tag} ${attrs}>t</${e.tag}>`;
            })
            .join('');
          const original = doc.documentElement.outerHTML;

          const fixers = registryOf(
            ...RULES.map((rule, i) => {
              const spec = fixerSpecs[i]!;
              return fakeFixer(rule, {
                ...(spec.attr ? { attr: spec.attr, value: spec.value } : {}),
                fail: spec.fail,
              });
            }),
          );
          const events = new EventBus();
          const ex = new Exorcism({
            doc, fixers, events, pacingMs: 0, batchSize: 3,
            audit: async (d) => fakeAudit(d, IMPACT),
          });
          if (cancelAfter !== undefined) {
            events.on('exorcism:progress', (e) => { if (e.done >= cancelAfter) ex.cancel(); });
          }

          await ex.run();
          await ex.undoAll();
          return doc.documentElement.outerHTML === original;
        },
      ),
      { numRuns: runs(150), seed: 7 },
    );
  });
});
