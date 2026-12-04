/**
 * Draft prebaked answers for Haunted Hollow using the cloud AI endpoint.
 *
 *   pnpm prebake                                     (uses http://localhost:5173/api)
 *   API_URL=https://<project>.vercel.app/api pnpm prebake
 *
 * Needs the dev server running (pnpm dev) and a Groq key in apps/web/.env.local
 * (or a deployed API_URL). Writes
 * apps/web/public/prebaked/haunted-hollow.generated.json and prints a review
 * table. It never overwrites the reviewed haunted-hollow.json: copy the lines
 * you approve by hand.
 */

import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { chromium } from '@playwright/test';
import { postProcess } from '../packages/core/src/ai/prompts';
import { products } from '../apps/web/src/haunted-hollow/products';

const BASE = process.env.BASE_URL ?? 'http://localhost:5173';
const API = (process.env.API_URL ?? `${BASE}/api`).replace(/\/+$/, '');
// Outside public/ so drafts never ship with the site. Git-ignored.
const OUT = resolve('scripts/output/haunted-hollow.generated.json');

interface PrebakeRequest {
  key: string;
  kind: 'image' | 'name';
  imageBase64?: string;
  html?: string;
  context: string;
}

async function ask(req: PrebakeRequest): Promise<{ text: string; decorative: boolean; backend: string } | null> {
  const path = req.kind === 'image' ? '/describe-image' : '/name-element';
  const payload = req.kind === 'image'
    ? { imageBase64: req.imageBase64, context: req.context }
    : { html: req.html, context: req.context };
  const res = await fetch(API + path, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    console.warn(`  ${req.key}: HTTP ${res.status} ${await res.text()}`);
    return null;
  }
  const body = (await res.json()) as { text?: string; name?: string; decorative?: boolean; backend: string };
  const clean = postProcess(body.text ?? body.name ?? '', req.kind === 'image' ? 'alt' : 'name');
  if (body.decorative) return { text: '', decorative: true, backend: body.backend };
  return clean ? { ...clean, backend: body.backend } : null;
}

async function main() {
  const health = await fetch(`${API}/health`).then((r) => r.json()).catch(() => null) as { groq?: boolean } | null;
  if (!health?.groq) {
    console.error(`${API}/health reports no Groq key. Add GROQ_API_KEY to apps/web/.env.local and restart pnpm dev,`);
    console.error('or set API_URL to your Vercel deployment, e.g. API_URL=https://<project>.vercel.app/api');
    process.exit(1);
  }

  const browser = await chromium.launch();
  const page = await browser.newPage();
  const pages = ['/haunted-hollow', ...products.map((p) => `/haunted-hollow/p/${p.slug}`)];
  const requests = new Map<string, PrebakeRequest>();

  for (const path of pages) {
    await page.goto(BASE + path);
    await page.waitForFunction(() => '__possessed' in window);
    if (path === '/haunted-hollow') await page.click('[data-hh-id="cart-btn"]');
    const found = await page.evaluate(() =>
      (window as unknown as { __possessed: { collectPrebakeRequests: () => Promise<PrebakeRequest[]> } })
        .__possessed.collectPrebakeRequests(),
    );
    for (const r of found) if (!requests.has(r.key)) requests.set(r.key, r);
  }
  await browser.close();

  const out: Record<string, unknown> = {};
  const rows: string[] = ['| Key | Kind | Backend | Answer |', '|---|---|---|---|'];
  for (const req of requests.values()) {
    if (req.kind === 'image' && !req.imageBase64) {
      rows.push(`| ${req.key} | image | — | (image could not be prepared) |`);
      continue;
    }
    const answer = await ask(req);
    // Respect Groq's per-minute token limit for images.
    if (req.kind === 'image') await new Promise((r) => setTimeout(r, 20_000));
    if (!answer) {
      rows.push(`| ${req.key} | ${req.kind} | — | (no usable answer) |`);
      continue;
    }
    out[req.key] = { kind: req.kind, text: answer.text, ...(answer.decorative ? { decorative: true } : {}) };
    rows.push(`| ${req.key} | ${req.kind} | ${answer.backend} | ${answer.decorative ? '(decorative)' : answer.text} |`);
  }

  writeFileSync(OUT, JSON.stringify(out, null, 2) + '\n');
  console.log(rows.join('\n'));
  console.log(`\nDraft written to ${OUT}. Review it, then copy approved entries into haunted-hollow.json.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
