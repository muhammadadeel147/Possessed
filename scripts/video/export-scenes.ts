/** Writes video-out/scenes.json for voice.ps1 and assemble.ps1. */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SCENES, SENTENCE_GAP_MS, TAIL_MS } from './scenes';

const OUT = resolve(dirname(fileURLToPath(import.meta.url)), '../../video-out');
mkdirSync(OUT, { recursive: true });
writeFileSync(resolve(OUT, 'scenes.json'), JSON.stringify({ sentenceGapMs: SENTENCE_GAP_MS, tailMs: TAIL_MS, scenes: SCENES }, null, 2));
console.log(`Wrote ${resolve(OUT, 'scenes.json')}`);
