/**
 * Records the demo video's screen, scene by scene, against the live site.
 * Actions are timed to the narration sentences measured by voice.ps1, so the
 * picture matches the voiceover. Writes video-out/clips/<clip>.webm and
 * video-out/marks.json (where each clip's timeline starts in its video).
 *
 * Usage: tsx scripts/video/record.ts [baseUrl]
 */
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import type { Browser, Page } from '@playwright/test';
import { SCENES, SENTENCE_GAP_MS, TAIL_MS } from './scenes';
import type { Scene } from './scenes';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const OUT = resolve(ROOT, 'video-out');
const CLIPS = resolve(OUT, 'clips');
const BASE = (process.argv[2] ?? 'https://possessed-rust.vercel.app').replace(/\/+$/, '');
const SIZE = { width: 1280, height: 720 };
const FONTS = resolve(ROOT, 'apps/web/public/assets/fonts');
const font = (f: string) => `data:font/woff2;base64,${readFileSync(resolve(FONTS, f)).toString('base64')}`;

type Durations = Record<string, { reader: number[] | number; narration: number[] | number }>;
const durations = JSON.parse(readFileSync(resolve(OUT, 'durations.json'), 'utf8').replace(/^\uFEFF/, '')) as Durations;
const list = (v: number[] | number | undefined): number[] => (v === undefined ? [] : Array.isArray(v) ? v : [v]);

/** Offsets (ms from the scene start) of each narration sentence, and the scene length. */
export function timeline(scene: Scene): { starts: number[]; length: number } {
  const d = durations[scene.id]!;
  const narration = list(d.narration);
  let t = (scene.reader?.length ?? 0) * (scene.readerGapMs ?? 0) + scene.leadMs;
  const starts: number[] = [];
  narration.forEach((ms, i) => {
    starts.push(t);
    t += ms + (i < narration.length - 1 ? SENTENCE_GAP_MS : 0);
  });
  return { starts, length: t + TAIL_MS };
}

const scene = (id: string) => SCENES.find((s) => s.id === id)!;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** A clock for one clip: `at(ms)` waits until that point of the clip's timeline. */
function clock() {
  const t0 = Date.now();
  return { t0, at: async (ms: number) => { const wait = t0 + ms - Date.now(); if (wait > 0) await sleep(wait); } };
}

const LABEL_CSS = `position:fixed;left:24px;bottom:22px;z-index:2147483647;pointer-events:none;
  font:600 15px/1.3 Inter,system-ui,sans-serif;letter-spacing:.04em;color:#ECE6D9;background:rgba(7,6,11,.86);
  border:1px solid rgba(124,255,178,.55);border-radius:10px;padding:8px 14px;box-shadow:0 8px 24px rgba(0,0,0,.4)`;

async function label(page: Page, text: string): Promise<void> {
  await page.evaluate(({ text, css }) => {
    let el = document.getElementById('video-label');
    if (!el) {
      el = document.createElement('div');
      el.id = 'video-label';
      el.setAttribute('style', css);
      el.setAttribute('aria-hidden', 'true');
      document.documentElement.appendChild(el);
    }
    el.textContent = text;
    el.style.display = text ? 'block' : 'none';
  }, { text, css: LABEL_CSS });
}

/** Visible pointer (headless video has no OS cursor). Top document only. */
const CURSOR_SCRIPT = `
if (window.top === window) {
  addEventListener('DOMContentLoaded', () => {
    const c = document.createElement('div');
    c.setAttribute('aria-hidden','true');
    c.style.cssText = 'position:fixed;left:0;top:0;width:18px;height:18px;margin:-9px 0 0 -9px;border-radius:50%;background:rgba(236,230,217,.9);border:2px solid #07060B;box-shadow:0 0 0 3px rgba(124,255,178,.5);z-index:2147483647;pointer-events:none;transition:transform 60ms linear;display:none';
    document.documentElement.appendChild(c);
    addEventListener('mousemove', (e) => { c.style.display='block'; c.style.transform = 'translate(' + e.clientX + 'px,' + e.clientY + 'px)'; }, true);
  });
}
// Silent speech that ends on a steady beat, so captions keep a readable pace.
if (typeof speechSynthesis !== 'undefined') {
  const gap = window.top === window ? 1700 : 1150;
  speechSynthesis.speak = (u) => { setTimeout(() => u.onend && u.onend(new Event('end')), gap); };
  speechSynthesis.cancel = () => {};
}`;

async function glide(page: Page, x: number, y: number, steps = 18): Promise<void> {
  await page.mouse.move(x, y, { steps });
}

async function clickByRole(page: Page, role: 'button' | 'switch' | 'tab', name: string | RegExp): Promise<void> {
  const el = page.getByRole(role, { name }).first();
  await el.scrollIntoViewIfNeeded();
  const box = await el.boundingBox();
  if (box) await glide(page, box.x + box.width / 2, box.y + box.height / 2);
  await el.click();
}

const ONLY = process.env['CLIPS']?.split(',');

async function record(browser: Browser, clip: string, run: (page: Page) => Promise<number>): Promise<void> {
  if (ONLY && !ONLY.includes(clip)) return;
  const context = await browser.newContext({
    viewport: SIZE,
    recordVideo: { dir: CLIPS, size: SIZE },
    reducedMotion: 'no-preference',
  });
  await context.addInitScript(CURSOR_SCRIPT);
  await context.addInitScript(() => {
    try {
      localStorage.setItem('possessed:web-settings', JSON.stringify({ pacing: 'cinematic', followRitual: true }));
    } catch {
      /* storage blocked */
    }
  });
  const page = await context.newPage();
  const created = Date.now();
  const start = await run(page);
  marks[clip] = start - created;
  const video = page.video();
  await context.close();
  const path = await video!.path();
  renameSync(path, resolve(CLIPS, `${clip}.webm`));
  console.log(`clip ${clip}: timeline starts at ${marks[clip]} ms`);
}

const marks: Record<string, number> = {};

async function htmlCard(page: Page, body: string): Promise<void> {
  await page.setContent(`<!doctype html><html lang="en"><head><style>
    @font-face { font-family: 'IM Fell English SC'; src: url(${font('im-fell-english-sc.woff2')}) format('woff2'); }
    @font-face { font-family: 'Inter'; src: url(${font('inter-variable.woff2')}) format('woff2'); }
    @font-face { font-family: 'JetBrains Mono'; src: url(${font('jetbrains-mono-variable.woff2')}) format('woff2'); }
    html,body{margin:0;height:100%;background:#07060B;color:#ECE6D9;font-family:Inter,sans-serif}
    .wrap{height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;gap:18px;
      background:radial-gradient(circle at 50% 40%, rgba(124,255,178,.13), rgba(157,140,255,.04) 45%, transparent 70%)}
    h1{font-family:'IM Fell English SC',serif;font-weight:400;font-size:112px;margin:0;line-height:1}
    .tag{font-family:'IM Fell English SC',serif;font-size:38px;margin:0}
    .muted{color:#A49FB0;font-size:22px;margin:0}
    .url{font-family:'JetBrains Mono',monospace;font-size:28px;color:#7CFFB2;margin:8px 0 0}
    .fade{opacity:0;transition:opacity .9s cubic-bezier(.2,.8,.2,1)} .show{opacity:1}
    .term{width:980px;text-align:left;background:#121019;border:1px solid #1C1926;border-radius:16px;padding:26px 30px;font:18px/1.7 'JetBrains Mono',monospace;box-shadow:0 30px 80px rgba(0,0,0,.5)}
    .ok{color:#7CFFB2}.c{color:#A49FB0}.w{color:#F5C66B}.h{font-family:'IM Fell English SC',serif;font-size:44px;margin:0 0 6px}
  </style></head><body>${body}</body></html>`);
  await page.evaluate(() => document.fonts.ready);
}

const reveal = (page: Page, sel: string) => page.evaluate((s) => document.querySelector(s)?.classList.add('show'), sel);

async function main(): Promise<void> {
  mkdirSync(CLIPS, { recursive: true });
  const browser = await chromium.launch();
  try {
    // 1. Cold open: the hero reads an unlabelled product card.
    await record(browser, 'A', async (page) => {
      await page.goto(`${BASE}/`);
      await page.evaluate(() => document.fonts.ready);
      await page.mouse.move(640, 600);
      await sleep(400);
      const { t0, at } = clock();
      await page.getByRole('button', { name: 'Hear what a screen reader hears' }).click();
      await at(timeline(scene('01-cold-open')).length);
      return t0;
    });

    // 2. Title: the landing page and the spirit cards.
    await record(browser, 'B', async (page) => {
      await page.goto(`${BASE}/`);
      await page.evaluate(() => document.fonts.ready);
      await sleep(500);
      const tl = timeline(scene('02-title'));
      const { t0, at } = clock();
      await at(tl.starts[2]!);
      await page.evaluate(() => document.getElementById('spirits')?.scrollIntoView({ behavior: 'smooth' }));
      await at(tl.starts[3]!);
      const cards = page.locator('#spirits li');
      const per = (tl.length - tl.starts[3]!) / 6;
      for (let i = 0; i < 6; i++) {
        const box = await cards.nth(i).boundingBox();
        if (box) await glide(page, box.x + box.width / 2, box.y + 140, 12);
        await at(tl.starts[3]! + per * (i + 1) - 100);
        if (i === 2) await page.mouse.wheel(0, 380);
      }
      await at(tl.length);
      return t0;
    });

    // 3–6. The Séance: spirits, the Void, the exorcism, the Void again.
    await record(browser, 'C', async (page) => {
      await page.goto(`${BASE}/seance?tour`);
      await page.getByRole('button', { name: 'Begin the tour' }).waitFor();
      await page.frameLocator('iframe').locator('[data-hh-id="hh-root"]').waitFor();
      await sleep(800);
      const frame = page.frameLocator('iframe');
      const store = async () => (await page.locator('iframe').boundingBox())!;
      const s3 = timeline(scene('03-spirits'));
      const s4 = timeline(scene('04-void'));
      const s5 = timeline(scene('05-exorcism'));
      const s6 = timeline(scene('06-after'));
      const o4 = s3.length;
      const o5 = o4 + s4.length;
      const o6 = o5 + s5.length;
      const { t0, at } = clock();

      await label(page, 'Haunted Hollow · a store broken on purpose');
      await glide(page, 400, 380);
      await at(s3.starts[1]!);
      await label(page, 'The Fog · low vision');
      await clickByRole(page, 'button', 'Begin the tour');
      await at(s3.starts[2]!);
      await label(page, 'The Drain · colour vision deficiency');
      await clickByRole(page, 'button', 'Next: the Drain');
      await sleep(2600);
      const select = page.locator('#sc-drain-mode');
      if (await select.count()) {
        await select.scrollIntoViewIfNeeded();
        await select.selectOption('achromatopsia');
      }
      await at(s3.starts[3]!);
      await label(page, 'The Tunnel · tunnel vision');
      await clickByRole(page, 'button', 'Release all');
      await clickByRole(page, 'switch', 'The Tunnel');
      const b = await store();
      await glide(page, b.x + b.width * 0.3, b.y + b.height * 0.35, 25);
      await glide(page, b.x + b.width * 0.62, b.y + b.height * 0.45, 30);
      await at(s3.starts[4]!);
      await label(page, 'The Scramble · letter instability');
      await clickByRole(page, 'button', 'Release all');
      await clickByRole(page, 'switch', 'The Scramble');
      await frame.locator('body').evaluate(() => window.scrollTo({ top: 700, behavior: 'smooth' }));
      await at(s3.starts[5]!);
      await label(page, 'The Tremor · motor tremor');
      await frame.locator('body').evaluate(() => window.scrollTo({ top: 0, behavior: 'smooth' }));
      await clickByRole(page, 'button', 'Release all');
      await clickByRole(page, 'button', 'Next: the Tremor');
      const icons = [[0.92, 0.17], [0.96, 0.17], [0.92, 0.17]] as const;
      for (const [fx, fy] of icons) {
        await glide(page, b.x + b.width * fx, b.y + b.height * fy, 20);
        await page.mouse.down();
        await page.mouse.up();
        await sleep(700);
      }

      await at(o4 + s4.starts[0]!);
      await label(page, 'The Void · a screen reader');
      await clickByRole(page, 'button', 'Next: the Void');
      await at(o4 + s4.starts[1]!);
      await page.keyboard.press('a');

      await at(o5 + s5.starts[0]!);
      await label(page, 'The Exorcism · audit, fix, re-audit');
      await page.keyboard.press('Escape');
      await clickByRole(page, 'button', 'Next: begin the exorcism');
      await page.getByRole('heading', { name: 'The ritual is complete' }).waitFor({ timeout: 120_000 });

      await at(o6);
      await label(page, 'The Void · after the exorcism');
      await page.evaluate(() => document.querySelector('.ss-console-scroll')?.scrollTo({ top: 0 }));
      await clickByRole(page, 'switch', 'The Void');
      await page.evaluate(() => (document.querySelector('iframe') as HTMLIFrameElement).contentWindow?.focus());
      await sleep(300);
      // B jumps to the next button: the newly named controls.
      for (let i = 0; i < 4; i++) {
        await page.keyboard.press('b');
        await sleep(1150);
      }
      await at(o6 + s6.length);
      return t0;
    });

    // 7. The Grimoire.
    await record(browser, 'D', async (page) => {
      await page.goto(`${BASE}/grimoire/demo`);
      await page.getByRole('heading', { name: 'Every fix' }).waitFor();
      await sleep(400);
      const tl = timeline(scene('07-grimoire'));
      const { t0, at } = clock();
      await glide(page, 640, 300);
      await sleep(1200);
      const rows = page.locator('details > summary');
      await rows.first().scrollIntoViewIfNeeded();
      await page.mouse.wheel(0, 420);
      await sleep(700);
      for (const i of [0, 1]) {
        const box = await rows.nth(i).boundingBox();
        if (box) await glide(page, box.x + 200, box.y + box.height / 2, 14);
        await rows.nth(i).click();
        await sleep(1500);
      }
      await at(tl.starts[1]!);
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'smooth' }));
      await at(tl.length);
      return t0;
    });

    // 8. Built with Kiro.
    await record(browser, 'E', async (page) => {
      const tl = timeline(scene('08-kiro'));
      await htmlCard(page, `<div class="wrap">
        <p class="h fade show" id="k0">Built with Kiro</p>
        <div class="term fade" id="k1">
          <div><span class="c">.kiro/</span></div>
          <div>&nbsp;&nbsp;steering/ <span class="c">product · tech · structure · accessibility-ethics · design-system · spirits · ai-layer</span></div>
          <div>&nbsp;&nbsp;specs/ <span class="c">10 specs, one per stage</span></div>
          <div>&nbsp;&nbsp;hooks/ <span class="c">test-core-on-save · property-guard · ethics-copy-review · self-exorcism · scaffold-new-fixer · kiro-usage-log</span></div>
        </div>
        <div class="term fade" id="k2">
          <div>$ pnpm guard:props</div>
          <div class="ok">✓ 48 properties · 9 files · 1,000+ runs each</div>
          <div class="w">fast-check found:</div>
          <div>&nbsp;&nbsp;contrast fixer · black text on rgb(0, 58, 252) at 7:1</div>
          <div>&nbsp;&nbsp;undo · &lt;p title="old"&gt; came back reordered</div>
          <div>&nbsp;&nbsp;the Drain · possessing twice never restored the page</div>
        </div>
        <p class="muted fade" id="k3">Hooks rerun the tests and Possessed's own axe audit on every save</p>
      </div>`);
      await page.evaluate(() => { const w = document.querySelector('.wrap') as HTMLElement; w.style.gap = '14px'; });
      const { t0, at } = clock();
      await at(tl.starts[1]!);
      await reveal(page, '#k1');
      await at(tl.starts[2]!);
      await reveal(page, '#k2');
      await at(tl.starts[3]!);
      await reveal(page, '#k3');
      await at(tl.length);
      return t0;
    });

    // 9. End card.
    await record(browser, 'F', async (page) => {
      const tl = timeline(scene('09-end'));
      await htmlCard(page, `<div class="wrap">
        <h1 class="fade" id="e0">Possessed</h1>
        <p class="tag fade" id="e1">Your website is haunted by the barriers you built.</p>
        <p class="muted fade" id="e2">Feel them. Then exorcise them.</p>
        <p class="url fade" id="e3">possessed-rust.vercel.app</p>
        <p class="muted fade" id="e4" style="font-size:18px">Chrome extension · in-browser demo · free and open source · built with Kiro for Kiroween 2026</p>
      </div>`);
      const { t0, at } = clock();
      await reveal(page, '#e0');
      await sleep(500);
      await reveal(page, '#e1');
      await sleep(700);
      await reveal(page, '#e2');
      await at(tl.starts[1]!);
      await reveal(page, '#e3');
      await sleep(600);
      await reveal(page, '#e4');
      await at(tl.length);
      return t0;
    });
  } finally {
    await browser.close();
  }
  const markFile = resolve(OUT, 'marks.json');
  const previous = ONLY ? (JSON.parse(readFileSync(markFile, 'utf8')) as Record<string, number>) : {};
  writeFileSync(markFile, JSON.stringify({ ...previous, ...marks }, null, 2));
}

main().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
