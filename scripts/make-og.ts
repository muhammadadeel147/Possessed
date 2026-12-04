/**
 * Renders the Open Graph image (apps/web/public/og.png, 1200×630) from an SVG
 * design, with the self-hosted fonts, in headless Chromium.
 *
 * Rendered locally and committed: Vercel's build image has none of these fonts,
 * so rendering there would fall back to a generic serif. Usage: pnpm og
 */
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const FONTS = resolve(ROOT, 'apps/web/public/assets/fonts');
const font = (file: string) => `data:font/woff2;base64,${readFileSync(resolve(FONTS, file)).toString('base64')}`;

const SVG = `
<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <defs>
    <radialGradient id="glow" cx="50%" cy="38%" r="60%">
      <stop offset="0" stop-color="#7CFFB2" stop-opacity=".16"/>
      <stop offset=".55" stop-color="#9D8CFF" stop-opacity=".05"/>
      <stop offset="1" stop-color="#07060B" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="meter" x1="0" x2="1">
      <stop offset="0" stop-color="#7CFFB2"/><stop offset=".5" stop-color="#F5C66B"/><stop offset="1" stop-color="#E0485F"/>
    </linearGradient>
  </defs>
  <rect width="1200" height="630" fill="#07060B"/>
  <rect width="1200" height="630" fill="url(#glow)"/>
  <rect x="24" y="24" width="1152" height="582" rx="18" fill="none" stroke="#1C1926" stroke-width="2"/>
  <text x="600" y="250" text-anchor="middle" font-family="IM Fell English SC" font-size="132" fill="#ECE6D9">Possessed</text>
  <text x="600" y="330" text-anchor="middle" font-family="IM Fell English SC" font-size="40" fill="#ECE6D9">Your website is haunted by the barriers you built.</text>
  <text x="600" y="382" text-anchor="middle" font-family="Inter" font-size="26" fill="#A49FB0">Feel them. Then exorcise them.</text>
  <g transform="translate(300 448)">
    <rect width="600" height="18" rx="9" fill="#1C1926"/>
    <rect width="594" height="18" rx="9" fill="url(#meter)"/>
    <text x="0" y="58" font-family="Inter" font-size="22" fill="#A49FB0">Possession Level</text>
    <text x="600" y="58" text-anchor="end" font-family="JetBrains Mono" font-size="22" fill="#ECE6D9">99% → 0%</text>
  </g>
  <text x="600" y="580" text-anchor="middle" font-family="Inter" font-size="20" fill="#A49FB0">An accessibility tool · Chrome extension · in-browser Séance demo</text>
</svg>`;

const HTML = `<!doctype html><html><head><style>
@font-face { font-family: 'IM Fell English SC'; src: url(${font('im-fell-english-sc.woff2')}) format('woff2'); }
@font-face { font-family: 'Inter'; src: url(${font('inter-variable.woff2')}) format('woff2'); }
@font-face { font-family: 'JetBrains Mono'; src: url(${font('jetbrains-mono-variable.woff2')}) format('woff2'); }
html, body { margin: 0; background: #07060B; }
</style></head><body>${SVG}</body></html>`;

async function main(): Promise<void> {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
    await page.setContent(HTML);
    await page.evaluate(() => document.fonts.ready);
    const out = resolve(ROOT, 'apps/web/public/og.png');
    await page.screenshot({ path: out, clip: { x: 0, y: 0, width: 1200, height: 630 } });
    console.log(`Wrote ${out}`);
  } finally {
    await browser.close();
  }
}

main().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
