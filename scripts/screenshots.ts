/**
 * Captures the README and docs screenshots into docs/screenshots/.
 * Needs `pnpm dev` running. Usage: pnpm screenshots [baseUrl]
 */
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import type { Page } from '@playwright/test';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = resolve(ROOT, 'docs/screenshots');
const base = (process.argv[2] ?? 'http://localhost:5173').replace(/\/+$/, '');

async function shot(page: Page, name: string): Promise<void> {
  await page.screenshot({ path: resolve(OUT, `${name}.png`) });
  console.log(`docs/screenshots/${name}.png`);
}

async function main(): Promise<void> {
  mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1366, height: 860 } });
    // Speech is silent and quick in captures.
    await page.addInitScript(() => {
      if (typeof speechSynthesis === 'undefined') return;
      speechSynthesis.speak = (u: SpeechSynthesisUtterance) => {
        setTimeout(() => u.onend?.(new Event('end') as SpeechSynthesisEvent), 1200);
      };
      speechSynthesis.cancel = () => {};
    });

    await page.goto(`${base}/`);
    await page.waitForTimeout(600);
    await shot(page, 'landing-hero');
    await page.getByRole('button', { name: 'Hear what a screen reader hears' }).click();
    await page.waitForTimeout(2000);
    await shot(page, 'hero-void-captions');
    await page.locator('#spirits').scrollIntoViewIfNeeded();
    await page.locator('#spirits li').first().hover();
    await page.waitForTimeout(500);
    await shot(page, 'spirit-cards');

    await page.goto(`${base}/seance?tour`);
    const frame = page.frameLocator('iframe');
    await page.getByRole('button', { name: 'Begin the tour' }).click();
    await page.getByRole('switch', { name: 'The Fog' }).and(page.locator('[aria-checked="true"]')).waitFor();
    await page.waitForTimeout(800);
    await shot(page, 'spirit-fog');
    await page.getByRole('button', { name: 'Next: the Drain' }).click();
    await page.waitForTimeout(800);
    await shot(page, 'spirit-drain');
    await page.getByRole('button', { name: 'Next: the Tremor' }).click();
    await frame.locator('body').hover({ position: { x: 880, y: 120 } });
    await page.waitForTimeout(800);
    await shot(page, 'spirit-tremor');
    await page.getByRole('button', { name: 'Next: the Void' }).click();
    await page.waitForTimeout(1500);
    await shot(page, 'spirit-void');
    await page.getByRole('button', { name: 'Next: begin the exorcism' }).click();
    await page.waitForTimeout(4000);
    await shot(page, 'exorcism-running');
    await page.getByRole('heading', { name: 'The ritual is complete' }).waitFor({ timeout: 120_000 });
    await page.waitForTimeout(800);
    await shot(page, 'exorcism-done');

    await page.goto(`${base}/grimoire/demo`);
    await page.getByRole('heading', { name: 'Every fix' }).waitFor();
    await page.locator('details').first().locator('summary').click();
    await shot(page, 'grimoire');
  } finally {
    await browser.close();
  }
}

main().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
