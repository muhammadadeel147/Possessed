/**
 * banish.ts — fade a spirit's effect down to nothing, then exorcise it.
 * Instant under reduced motion / calm mode.
 */

import type { MotionPolicy } from '../host/motion';
import type { SpiritRegistry } from '../spirits/registry';
import type { SpiritId } from '../spirits/types';

export interface BanishOptions {
  durationMs?: number;
  /** Injectable for tests. */
  frame?: (cb: (t: number) => void) => void;
  now?: () => number;
}

const defaultFrame = (cb: (t: number) => void) =>
  typeof requestAnimationFrame === 'function' ? requestAnimationFrame(cb) : setTimeout(() => cb(Date.now()), 16);

export async function banishSpirit(
  spirits: SpiritRegistry,
  id: SpiritId,
  motion: MotionPolicy,
  options: BanishOptions = {},
): Promise<void> {
  const spirit = spirits.get(id);
  if (!spirit?.active) return;

  const duration = options.durationMs ?? 600;
  const from = spirits.intensityOf(id) ?? 1;

  if (!motion.reduced && duration > 0 && from > 0) {
    const frame = options.frame ?? defaultFrame;
    const now = options.now ?? (() => performance.now());
    const start = now();
    await new Promise<void>((resolve) => {
      const step = () => {
        if (!spirit.active) { resolve(); return; }
        const t = Math.min(1, (now() - start) / duration);
        spirits.setIntensity(id, from * (1 - t));
        if (t >= 1) resolve();
        else frame(step);
      };
      frame(step);
    });
  }

  spirits.exorcise(id);
}

/** Toast copy for a banished spirit, e.g. "The Tremor has been banished". */
export function banishedMessage(name: string): string {
  return `${name} has been banished`;
}
