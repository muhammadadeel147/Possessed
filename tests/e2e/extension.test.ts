import { test as base, chromium, expect } from '@playwright/test';
import type { BrowserContext, Page, Worker } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { execSync } from 'node:child_process';
import path from 'node:path';

// The e2e build adds localhost host permissions, so the test can inject the
// content script without the toolbar click a real user would make.
const EXTENSION = path.resolve(__dirname, '../../apps/extension/dist-e2e');
const STORE = 'http://localhost:5173/haunted-hollow';
const WCAG = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

const test = base.extend<{ context: BrowserContext; worker: Worker; extensionId: string }>({
  // eslint-disable-next-line no-empty-pattern
  context: async ({}, use) => {
    const context = await chromium.launchPersistentContext('', {
      channel: 'chromium',
      args: [`--disable-extensions-except=${EXTENSION}`, `--load-extension=${EXTENSION}`],
    });
    // Offline except the dev server: AI answers come from prebaked + heuristics only.
    await context.route((url) => !/^(https?:\/\/(localhost|127\.0\.0\.1)|chrome-extension:)/.test(url.href), (r) => r.abort());
    await use(context);
    await context.close();
  },
  worker: async ({ context }, use) => {
    await use(context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker')));
  },
  extensionId: async ({ worker }, use) => {
    await use(worker.url().split('/')[2]!);
  },
});

test.beforeAll(() => {
  execSync('pnpm --filter @possessed/extension build:e2e', { stdio: 'inherit', cwd: path.resolve(__dirname, '../..') });
});

async function setSettings(worker: Worker, settings: Record<string, unknown>) {
  await worker.evaluate((s) => chrome.storage.local.set({ 'possessed:settings': s }), settings);
}

async function storeTab(worker: Worker): Promise<number> {
  return worker.evaluate(async (url) => {
    const [tab] = await chrome.tabs.query({ url: `${url}*` });
    return tab!.id!;
  }, STORE);
}

async function openStore(context: BrowserContext): Promise<Page> {
  const page = await context.newPage();
  await page.goto(STORE);
  await page.waitForLoadState('networkidle');
  return page;
}

async function seriousOrCritical(page: Page): Promise<string[]> {
  const r = await new AxeBuilder({ page }).withTags(WCAG).analyze();
  return r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${v.id} (${v.nodes.length})`);
}

test('the service worker can possess Haunted Hollow and exorcise it', async ({ context, worker }) => {
  const page = await openStore(context);
  await setSettings(worker, { safetyAccepted: true, pacing: 'fast', followRitual: false, calmMode: true });
  const tabId = await storeTab(worker);

  const send = (command: Record<string, unknown>) =>
    worker.evaluate(
      async ({ tabId, command }) => {
        await chrome.scripting.executeScript({ target: { tabId }, files: ['content.js'] });
        return chrome.tabs.sendMessage(tabId, { kind: 'possessed-command', command });
      },
      { tabId, command },
    ) as Promise<{ ok: boolean; value?: unknown; error?: string }>;

  const possessed = await send({ name: 'togglePossession' });
  expect(possessed.ok, possessed.error).toBe(true);
  await expect(page.locator('possessed-root')).toHaveCount(1);

  const exorcised = await send({ name: 'exorcise' });
  expect(exorcised.ok, exorcised.error).toBe(true);
  const summary = exorcised.value as { levelBefore: number; levelAfter: number; applied: number };
  console.log(`extension exorcism: ${summary.levelBefore}% → ${summary.levelAfter}%, ${summary.applied} fixes`);
  expect(summary.levelAfter).toBeLessThan(summary.levelBefore);
  expect(summary.levelAfter).toBeLessThan(25);
  await expect(page.locator('[data-hh-id="hero-image"]')).toHaveAttribute('alt', /candles/i);

  // Injecting twice must not create a second controller.
  const again = await send({ name: 'audit' });
  expect(again.ok).toBe(true);
});

test('the Séance Console drives the page, and passes its own audit', async ({ context, worker, extensionId }) => {
  const store = await openStore(context);
  await setSettings(worker, { safetyAccepted: false, pacing: 'fast', followRitual: false });
  const tabId = await storeTab(worker);

  const panel = await context.newPage();
  await panel.goto(`chrome-extension://${extensionId}/sidepanel.html?tab=${tabId}`);
  await expect(panel.getByRole('heading', { name: 'Before we begin' })).toBeVisible();
  await expect(panel.getByRole('switch', { name: 'The Fog' })).toBeDisabled();
  await panel.getByRole('button', { name: 'Begin the séance' }).click();

  await panel.getByRole('button', { name: 'Summon audit' }).click();
  const meter = panel.getByRole('meter', { name: 'Possession Level' });
  await expect(meter).not.toHaveAttribute('aria-valuenow', '0', { timeout: 15_000 });
  const before = Number(await meter.getAttribute('aria-valuenow'));
  expect(before).toBeGreaterThan(50);
  await expect(panel.getByText(/Last audit: \d+ violations across \d+ rules\./)).toBeVisible();

  await panel.getByRole('switch', { name: 'The Fog' }).click();
  await expect(panel.getByRole('switch', { name: 'The Fog' })).toHaveAttribute('aria-checked', 'true');
  await expect(store.locator('possessed-root')).toHaveCount(1);

  expect(await seriousOrCritical(panel), 'console violations while connected').toEqual([]);

  await panel.getByRole('button', { name: 'Begin Exorcism' }).click();
  await expect(panel.getByRole('tab', { name: /Grimoire \(\d+\)/ })).toBeVisible({ timeout: 30_000 });
  const after = Number(await meter.getAttribute('aria-valuenow'));
  expect(after).toBeLessThan(before);
  await expect(panel.getByRole('list', { name: 'Exorcism feed' })).toContainText('prebaked');

  await panel.getByRole('tab', { name: /Grimoire/ }).click();
  await expect(panel.getByRole('button', { name: 'Download .md' })).toBeVisible();
  await expect(panel.getByRole('list', { name: 'Fixes' }).getByRole('listitem').first()).toBeVisible();
  expect(await seriousOrCritical(panel), 'Grimoire tab violations').toEqual([]);

  await panel.getByRole('tab', { name: 'Settings' }).click();
  await expect(panel.getByRole('switch', { name: 'Allow cloud AI fallback ☁️' })).toHaveAttribute('aria-checked', 'false');
  expect(await seriousOrCritical(panel), 'Settings tab violations').toEqual([]);
});

test('pages Chrome protects get a clear message, and that screen passes its own audit', async ({ context, extensionId }) => {
  // With no ?tab, the panel follows the active tab, which is the panel page itself.
  const panel = await context.newPage();
  await panel.goto(`chrome-extension://${extensionId}/sidepanel.html`);
  await expect(panel.getByText('This page resists the séance')).toBeVisible();
  await expect(panel.getByText(/Extension pages can't be possessed/)).toBeVisible();
  expect(await seriousOrCritical(panel)).toEqual([]);
});
