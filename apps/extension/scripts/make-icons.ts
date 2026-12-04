/**
 * Render icon.svg to the PNG sizes Chrome needs, using Playwright's Chromium.
 *   tsx scripts/make-icons.ts
 * The PNGs are committed; rerun only after changing icon.svg.
 */

import { mkdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const svg = readFileSync(resolve(ROOT, 'icon.svg'), 'utf8');
const OUT = resolve(ROOT, 'public/icons');
mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch();
for (const size of [16, 32, 48, 128]) {
  const page = await browser.newPage({ viewport: { width: size, height: size }, deviceScaleFactor: 1 });
  await page.setContent(
    `<html><body style="margin:0;background:transparent">${svg.replace('<svg ', `<svg width="${size}" height="${size}" `)}</body></html>`,
  );
  await page.screenshot({ path: resolve(OUT, `icon-${size}.png`), omitBackground: true, clip: { x: 0, y: 0, width: size, height: size } });
  await page.close();
}
await browser.close();
console.log(`Icons written to ${OUT}`);
