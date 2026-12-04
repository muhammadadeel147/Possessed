/**
 * Runs the real extension on live public sites: summon every spirit, release
 * them, check for leftovers, then exorcise with heuristics only (no cloud AI).
 * Prints a Markdown table row per site and saves screenshots.
 *
 * Usage: pnpm --filter @possessed/extension build:e2e; tsx scripts/real-site-check.ts <url> [url...]
 */
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import type { Worker } from '@playwright/test';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SRC = resolve(ROOT, 'apps/extension/dist-e2e');
const EXT = resolve(ROOT, 'test-results/ext-real-sites');
const SHOTS = resolve(ROOT, 'docs/screenshots/real-sites');
const SPIRITS = ['fog', 'drain', 'tunnel', 'scramble', 'tremor', 'void'];

type Reply = { ok: boolean; value?: unknown; error?: string };

async function main(urls: string[]): Promise<void> {
  // A copy of the e2e build that may run on any site without a toolbar click.
  rmSync(EXT, { recursive: true, force: true });
  cpSync(SRC, EXT, { recursive: true });
  const manifestPath = resolve(EXT, 'manifest.json');
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8')) as Record<string, unknown>;
  manifest['host_permissions'] = ['<all_urls>'];
  writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));
  mkdirSync(SHOTS, { recursive: true });

  const context = await chromium.launchPersistentContext('', {
    channel: 'chromium',
    viewport: { width: 1366, height: 860 },
    args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`],
  });
  const worker: Worker = context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker'));
  await worker.evaluate((s) => chrome.storage.local.set({ 'possessed:settings': s }), {
    safetyAccepted: true, pacing: 'fast', followRitual: false, calmMode: true, cloud: false,
  });

  const rows: string[] = [];
  for (const url of urls) {
    const page = await context.newPage();
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    const name = new URL(url).hostname.replace(/^www\./, '');
    try {
      await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 45_000 });
      await page.waitForTimeout(2500);
      const tabId = await worker.evaluate(async (u) => {
        const [tab] = await chrome.tabs.query({ url: `${u}*` });
        return tab!.id!;
      }, url.replace(/#.*$/, ''));
      const send = (command: Record<string, unknown>) =>
        worker.evaluate(async ({ tabId, command }) => {
          await chrome.scripting.executeScript({ target: { tabId }, files: ['content.js'] });
          return chrome.tabs.sendMessage(tabId, { kind: 'possessed-command', command });
        }, { tabId, command }) as Promise<Reply>;
      const snapshot = () => page.evaluate(() => ({
        text: document.body.innerText.length,
        htmlStyle: document.documentElement.getAttribute('style') ?? '',
        bodyStyle: document.body.getAttribute('style') ?? '',
      }));

      const before = await snapshot();
      let t = Date.now();
      const audit = await send({ name: 'audit' });
      const auditMs = Date.now() - t;
      if (!audit.ok) throw new Error(`audit: ${audit.error}`);
      const level = audit.value as number;

      t = Date.now();
      for (const id of SPIRITS.filter((s) => s !== 'void')) {
        const r = await send({ name: 'spirit', id, active: true });
        if (!r.ok) throw new Error(`${id}: ${r.error}`);
      }
      const possessMs = Date.now() - t;
      await page.waitForTimeout(1200);
      await page.screenshot({ path: resolve(SHOTS, `${name}-possessed.png`) });
      await send({ name: 'releaseAll' });
      const v = await send({ name: 'spirit', id: 'void', active: true });
      if (!v.ok) throw new Error(`void: ${v.error}`);
      await page.waitForTimeout(800);
      await page.screenshot({ path: resolve(SHOTS, `${name}-void.png`) });
      await send({ name: 'releaseAll' });
      await page.waitForTimeout(1000); // Drain and Scramble restore on release
      const released = await snapshot();
      const leftovers = [
        released.htmlStyle !== before.htmlStyle ? 'html style changed' : '',
        released.bodyStyle !== before.bodyStyle ? 'body style changed' : '',
        released.text !== before.text ? `body text length ${before.text} → ${released.text}` : '',
      ].filter(Boolean);

      t = Date.now();
      const ex = await send({ name: 'exorcise' });
      const exMs = Date.now() - t;
      if (!ex.ok) throw new Error(`exorcise: ${ex.error}`);
      const s = ex.value as { levelBefore: number; levelAfter: number; applied: number; total: number };
      await page.screenshot({ path: resolve(SHOTS, `${name}-exorcised.png`) });
      const undo = await send({ name: 'undo' });

      rows.push(`| ${name} | ${level}% | ${auditMs} ms | ${possessMs} ms (5 spirits) | ${leftovers.join('; ') || 'none'} | ${s.levelBefore}% → ${s.levelAfter}%, ${s.applied} of ${s.total} fixes in ${(exMs / 1000).toFixed(1)} s | ${undo.ok ? 'ok' : undo.error} | ${errors.length ? errors.slice(0, 2).join('; ') : 'none'} |`);
    } catch (err) {
      rows.push(`| ${name} | — | — | — | — | FAILED: ${err instanceof Error ? err.message : String(err)} | — | ${errors.slice(0, 2).join('; ') || 'none'} |`);
    } finally {
      await page.close();
    }
  }
  await context.close();
  console.log('| Site | Level | Audit | Possess | Leftovers after release | Exorcism (heuristics only) | Undo | Page errors |');
  console.log('|---|---|---|---|---|---|---|---|');
  for (const r of rows) console.log(r);
}

main(process.argv.slice(2)).catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
