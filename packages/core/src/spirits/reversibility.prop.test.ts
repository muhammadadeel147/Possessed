/**
 * PROPERTY TEST: reversibility — Fog, Drain, Tunnel, Scramble, Tremor.
 *
 * For any random sequence of possess / setIntensity / exorcise operations,
 * after exorciseAll() the document state must equal the pre-possession state.
 *
 * Checks:
 * 1. documentElement.style.filter restored.
 * 2. <possessed-root> gone after destroy().
 * 3. No injected SVG elements remain.
 * 4. All text nodes restored to their original content.
 */

import { describe, it } from 'vitest';
import * as fc from 'fast-check';
import { Window } from 'happy-dom';
import { Fog } from './fog';
import { Drain } from './drain';
import { Tunnel } from './tunnel';
import { Scramble } from './scramble';
import { Tremor } from './tremor';
import { Void } from './void/void';
import { SpiritRegistry } from './registry';
import { PossessedHost } from '../host/possessed-host';
import { createMotionPolicy } from '../host/motion';
import type { SpiritContext } from './types';
import { runs } from '../test-support/runs';

type SpiritKey = 'fog' | 'drain' | 'tunnel' | 'scramble' | 'tremor' | 'void';

type Op =
  | { type: 'possess'; id: SpiritKey; intensity: number }
  | { type: 'setIntensity'; id: SpiritKey; intensity: number }
  | { type: 'exorcise'; id: SpiritKey };

const spiritId = fc.constantFrom<SpiritKey>(
  'fog', 'drain', 'tunnel', 'scramble', 'tremor', 'void',
);
const intensity = fc.float({ min: 0, max: 1, noNaN: true });

const opArb: fc.Arbitrary<Op> = fc.oneof(
  fc.record({ type: fc.constant('possess' as const), id: spiritId, intensity }),
  fc.record({ type: fc.constant('setIntensity' as const), id: spiritId, intensity }),
  fc
    .record({ type: fc.constant('exorcise' as const), id: spiritId, intensity: fc.constant(0) })
    .map(({ type, id }) => ({ type, id })),
);

function freshDoc(): Document {
  const win = new Window();
  const doc = win.document as unknown as Document;
  // Add some text content so Scramble has something to process
  doc.body.innerHTML = '<p>Hello world this is a test sentence for scrambling.</p><span>More text here</span>';
  return doc;
}

function allTextContent(doc: Document): string {
  return doc.body?.textContent ?? '';
}

function snapshot(doc: Document) {
  return {
    filter: doc.documentElement.style.filter,
    svgCount: doc.querySelectorAll('#possessed-drain-svg').length,
    hostPresent: !!doc.querySelector('possessed-root'),
    text: allTextContent(doc),
  };
}

describe('Reversibility property test: all 5 spirits', () => {
  it('exorciseAll restores document state for any operation sequence', () => {
    fc.assert(
      fc.property(
        fc.array(opArb, { minLength: 1, maxLength: 15 }),
        (ops) => {
          const doc = freshDoc();
          const host = new PossessedHost(doc);
          const motion = createMotionPolicy(false);
          const ac = new AbortController();
          const ctx: SpiritContext = { doc, host, motion, signal: ac.signal };

          const before = snapshot(doc);

          const registry = new SpiritRegistry();
          registry.register(new Fog());
          registry.register(new Drain());
          registry.register(new Tunnel());
          registry.register(new Scramble());
          registry.register(new Tremor());
          registry.register(new Void());

          for (const op of ops) {
            try {
              if (op.type === 'possess') {
                registry.possess(op.id, ctx, op.intensity);
              } else if (op.type === 'setIntensity') {
                const spirit = registry.get(op.id);
                if (spirit?.active) registry.setIntensity(op.id, op.intensity);
              } else {
                registry.exorcise(op.id);
              }
            } catch {
              // absorb invalid sequences
            }
          }

          registry.exorciseAll();
          host.destroy();
          ac.abort();

          const after = snapshot(doc);

          if (before.filter !== after.filter) return false;
          if (after.svgCount !== 0) return false;
          if (after.hostPresent) return false;
          if (before.text !== after.text) return false;

          return true;
        },
      ),
      { numRuns: runs(100), seed: 42 },
    );
  });
});
