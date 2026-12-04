/**
 * The handshake between /seance (parent) and Haunted Hollow in its iframe.
 *
 * The SeanceController must live inside the iframe: axe-core audits the window
 * it was loaded in, so a controller in the parent would audit the wrong page.
 * Both frames are same-origin, so the guest hands its controller to the parent
 * directly. No serialisation, no postMessage.
 */
import type { SeanceController, Settings } from '@possessed/console';

export const HOST_KEY = '__possessedSeanceHost';

export interface SeanceHost {
  /** The settings the controller should start with. */
  settings(): Settings;
  attach(controller: SeanceController): void;
  detach(controller: SeanceController): void;
}

/** The parent's host, if this window is Haunted Hollow inside /seance. */
export function findSeanceHost(win: Window): SeanceHost | null {
  if (win.parent === win) return null;
  try {
    const host = (win.parent as unknown as Record<string, unknown>)[HOST_KEY];
    return host && typeof host === 'object' ? (host as SeanceHost) : null;
  } catch {
    return null; // cross-origin parent
  }
}
