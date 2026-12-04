/**
 * copy.ts — user-facing wording shared by the Grimoire and the consoles.
 * Possessed never claims a page is "100% accessible" or "fully accessible".
 */

import type { FixSource } from '../fixers/types';

export const ZERO_LEVEL_MESSAGE =
  'No spirits detected by automated checks. Now invite a human exorcist: test with a real screen reader.';

export const DISCLAIMER =
  'Automated testing finds only some accessibility issues. Test with real assistive technology and disabled users.';

export const SOURCE_BADGE: Record<FixSource, string> = {
  rule: 'rule',
  'on-device': '🔒 on-device AI',
  cloud: '☁️ cloud AI',
  heuristic: '⚠️ heuristic',
  prebaked: '📜 prebaked',
};

/** "The page is 73% possessed." / the zero-level message. */
export function levelSentence(level: number): string {
  return level === 0 ? ZERO_LEVEL_MESSAGE : `The page is ${level}% possessed.`;
}
