/**
 * The Ritual tour: five steps a judge can complete by pressing Next.
 * Each step releases the previous spirit and performs its own action.
 */
import type { Command, ConsoleBackend } from '@possessed/console';
import type { SpiritId } from '@possessed/core';

export type TourStepId = 'fog' | 'drain' | 'tremor' | 'void' | 'exorcise';

export interface TourStep {
  id: TourStepId;
  title: string;
  body: string;
  /** CSS selector of the console element the coach mark points at. */
  target: string;
  /** Label of the button that moves on to this step. */
  enterLabel: string;
}

export const TOUR_STEPS: TourStep[] = [
  {
    id: 'fog',
    title: 'The Fog',
    body:
      'Low vision. Blur and lost contrast swallow the grey body copy and the gold prices first, because they were ' +
      'already faint: about 2:1 against the cream background, where WCAG asks for 4.5:1.',
    target: '[data-spirit="fog"]',
    enterLabel: 'Summon the Fog',
  },
  {
    id: 'drain',
    title: 'The Drain',
    body:
      'Colour vision deficiency, here protanopia. Colours that were meant to stand apart drift together. ' +
      'Anything the store says only with colour is lost.',
    target: '[data-spirit="drain"]',
    enterLabel: 'Next: the Drain',
  },
  {
    id: 'tremor',
    title: 'The Tremor',
    body:
      'Motor tremor. Move your pointer over the store and try the small icons in the header. ' +
      'The Tremor doesn’t live in the hand. It lives in the tiny buttons the store shipped. The keyboard is never affected.',
    target: '[data-spirit="tremor"]',
    enterLabel: 'Next: the Tremor',
  },
  {
    id: 'void',
    title: 'The Void',
    body:
      'Screen reader users navigate by listening. When a page has no labels, this is all they get. Focus is now in the store: ' +
      'press A to hear the page read aloud, the arrow keys to step through it, and Esc to leave.',
    target: '[data-spirit="void"]',
    enterLabel: 'Next: the Void',
  },
  {
    id: 'exorcise',
    title: 'The Exorcism',
    body:
      'Possessed audits the page, fixes what it can and re-audits after every batch. Watch the Possession Level fall. ' +
      'AI answers are labelled and flagged for human review in the Grimoire.',
    target: 'section[aria-labelledby="sc-exorcism-title"]',
    enterLabel: 'Next: begin the exorcism',
  },
];

const SPIRIT_OF: Partial<Record<TourStepId, SpiritId>> = { fog: 'fog', drain: 'drain', tremor: 'tremor', void: 'void' };

/** Commands that take the page from the previous step into `step`. */
export function commandsFor(step: TourStepId): Command[] {
  const release: Command = { name: 'releaseAll' };
  const spirit = SPIRIT_OF[step];
  if (step === 'drain') return [release, { name: 'drainMode', mode: 'protanopia' }, { name: 'spirit', id: 'drain', active: true }];
  if (spirit) return [release, { name: 'spirit', id: spirit, active: true }];
  return [release, { name: 'exorcise' }];
}

export async function runStep(backend: ConsoleBackend, step: TourStepId): Promise<void> {
  for (const c of commandsFor(step)) await backend.command(c);
}
