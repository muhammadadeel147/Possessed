import type { Grimoire } from './report';

export const GRIMOIRE_SCHEMA = 'possessed-grimoire/1';

export interface GrimoireJson extends Grimoire {
  schema: typeof GRIMOIRE_SCHEMA;
}

/** Machine-readable export. */
export function exportJson(grimoire: Grimoire): string {
  const doc: GrimoireJson = { schema: GRIMOIRE_SCHEMA, ...grimoire };
  return JSON.stringify(doc, null, 2) + '\n';
}
