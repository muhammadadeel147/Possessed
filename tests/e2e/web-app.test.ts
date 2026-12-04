import { test, expect } from '@playwright/test';
import type { Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

const WCAG = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

/** Speech ends quickly and deterministically in tests. */
async function fastSpeech(page: Page): Promise<void> {
  await page.addInitScript(() => {
    if (typeof speechSynthesis === 'undefined') return;
    speechSynthesis.speak = (u: SpeechSynthesisUtterance) => {
      setTimeout(() => u.onend?.(new Event('end') as SpeechSynthesisEvent), 150);
    };
    speechSynthesis.cancel = () => {};
  });
}

async function seriousViolations(page: Page, exclude?: string): Promise<string[]> {
  let builder = new AxeBuilder({ page }).withTags(WCAG);
  if (exclude) builder = builder.exclude(exclude);
  const { violations } = await builder.analyze();
  return violations
    .filter((v) => v.impact === 'serious' || v.impact === 'critical')
    .map((v) => `${v.id} (${v.nodes.length}): ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`);
}

async function meterValue(page: Page): Promise<number> {
  return Number(await page.getByRole('meter', { name: 'Possession Level' }).getAttribute('aria-valuenow'));
}

test.describe('landing page', () => {
  test('loads with its calls to action', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1, name: 'Possessed' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Possess the demo store' })).toHaveAttribute('href', '/seance?tour');
    await expect(page.getByRole('link', { name: /Get the extension/ })).toHaveAttribute('href', /releases\/latest$/);
    await expect(page.getByRole('heading', { name: 'Meet the spirits' })).toBeVisible();
    await expect(page.locator('#spirits li h3')).toHaveCount(6);
  });

  test('the hero Void demo plays captions, then shows the tagline', async ({ page }) => {
    await fastSpeech(page);
    await page.goto('/');
    const caption = page.getByTestId('hero-caption');
    await page.getByRole('button', { name: 'Hear what a screen reader hears' }).click();
    await expect(caption).toHaveText('button');
    await expect(caption).toHaveText('IMG_9154.jpg, image');
    await expect(page.getByText('Your website is haunted by the barriers you built.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Hear it after the exorcism' })).toBeVisible();
  });
});

test('the /seance ritual tour completes and the exorcism lowers the level', async ({ page }) => {
  test.setTimeout(120_000);
  await fastSpeech(page);
  await page.goto('/seance?tour');
  await expect(page.getByRole('heading', { name: 'Five steps, about two minutes' })).toBeVisible();
  await page.getByRole('button', { name: 'Begin in Calm Mode' }).click();

  await expect(page.getByRole('heading', { name: 'The Fog', level: 2 })).toBeVisible();
  await expect(page.getByRole('switch', { name: 'The Fog' })).toBeChecked();
  const before = await meterValue(page);
  expect(before).toBeGreaterThan(50);

  await page.getByRole('button', { name: 'Next: the Drain' }).click();
  await expect(page.getByRole('switch', { name: 'The Drain' })).toBeChecked();
  await expect(page.getByRole('switch', { name: 'The Fog' })).not.toBeChecked();

  await page.getByRole('button', { name: 'Next: the Tremor' }).click();
  await expect(page.getByRole('switch', { name: 'The Tremor' })).toBeChecked();

  await page.getByRole('button', { name: 'Next: the Void' }).click();
  await expect(page.getByRole('switch', { name: 'The Void' })).toBeChecked();

  await page.getByRole('button', { name: 'Next: begin the exorcism' }).click();
  await expect(page.getByRole('heading', { name: 'The ritual is complete' })).toBeVisible({ timeout: 100_000 });
  const after = await meterValue(page);
  expect(after).toBeLessThan(before);
  await expect(page.getByRole('tab', { name: /Grimoire \(\d+\)/ })).toBeVisible();
});

test('the bookmarklet bundle loads on a test page and possesses it', async ({ page, baseURL }) => {
  await page.setContent(
    '<!doctype html><html lang="en"><head><title>Test</title></head><body><main><h1>Test page</h1><button></button></main></body></html>',
  );
  await page.addScriptTag({ url: `${baseURL}/bookmarklet.js` });
  await expect(page.locator('possessed-root')).toHaveCount(1);
  expect(await page.evaluate(() => typeof window.__possessedBookmarklet)).toBe('object');

  // The panel lives in a closed shadow root, so drive it by keyboard.
  await page.keyboard.press('Enter'); // "Begin the séance"
  await page.keyboard.press('Tab'); // close button
  await page.keyboard.press('Tab'); // The Fog
  await page.keyboard.press('Tab'); // The Drain
  await page.keyboard.press('Enter');
  await expect.poll(() => page.evaluate(() => document.documentElement.style.filter)).toContain('possessed-drain');

  await page.evaluate(() => window.__possessedBookmarklet?.toggle());
  await expect(page.locator('possessed-root')).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.style.filter)).toBe('');
});

test.describe('self-exorcism: Possessed passes its own audit', () => {
  test('landing page', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'Meet the spirits' })).toBeVisible();
    expect(await seriousViolations(page)).toEqual([]);
  });

  test('séance console (the store iframe is excluded)', async ({ page }) => {
    await page.goto('/seance');
    await expect(page.getByRole('button', { name: 'Begin the séance' })).toBeVisible();
    expect(await seriousViolations(page, 'iframe')).toEqual([]);
  });

  test('sample Grimoire', async ({ page }) => {
    await page.goto('/grimoire/demo');
    await expect(page.getByRole('heading', { name: 'Every fix' })).toBeVisible();
    expect(await seriousViolations(page)).toEqual([]);
  });
});

declare global {
  interface Window {
    __possessedBookmarklet?: { toggle(): void; destroy(): void };
  }
}
