import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { FakeSpeech, PrebakedProvider } from '@possessed/core';
import { SeanceController } from './controller';
import { DEFAULT_SETTINGS } from './types';
import type { SeanceState, Settings } from './types';

const PAGE = `
  <main>
    <h1>Shop</h1>
    <img data-hh-id="hero-image" src="/IMG_4821.jpg">
    <button data-hh-id="cart-btn" class="icon-cart"><svg></svg></button>
    <a href="https://instagram.com/x"><svg></svg></a>
    <p>Hello</p>
  </main>`;

const prebaked = PrebakedProvider.fromMap({
  'hero-image': { kind: 'image', text: 'Six lit candles in a dark room' },
  'cart-btn': { kind: 'name', text: 'Open basket' },
});

let controller: SeanceController;

function make(settings: Partial<Settings> = {}) {
  controller = new SeanceController({
    doc: document,
    settings: { ...DEFAULT_SETTINGS, pacing: 'fast', followRitual: false, safetyAccepted: true, ...settings },
    providers: () => [prebaked],
    speech: new FakeSpeech(),
  });
  return controller;
}

const flush = () => new Promise((r) => setTimeout(r, 0));
const spirit = (s: SeanceState, id: string) => s.spirits.find((x) => x.id === id)!;

beforeEach(() => {
  document.documentElement.setAttribute('lang', 'en');
  document.title = 'Test shop';
  document.body.innerHTML = PAGE;
});

afterEach(() => {
  controller?.destroy();
  document.querySelector('possessed-root')?.remove();
});

describe('SeanceController', () => {
  it('starts unmeasured and does not touch the page until a command', () => {
    const c = make();
    expect(c.state.level).toBeNull();
    expect(c.state.spirits.map((s) => s.id)).toEqual(['fog', 'drain', 'tunnel', 'scramble', 'tremor', 'void']);
    expect(document.querySelector('possessed-root')).toBeNull();
  });

  it('audits, counts linked violations, and announces the level', async () => {
    const c = make();
    const level = (await c.run({ name: 'audit' })) as number;
    expect(level).toBeGreaterThan(0);
    const s = c.state;
    expect(s.level).toBe(level);
    expect(s.audit!.violations).toBeGreaterThan(0);
    expect(spirit(s, 'void').violations).toBeGreaterThanOrEqual(3); // image, button, link
    expect(s.announcement.text).toMatch(/possessed\. \d+ violations across \d+ rules\./);
  });

  it('possesses a spirit at its audit intensity (Auto), and the slider makes it manual', async () => {
    const c = make();
    await c.run({ name: 'spirit', id: 'void', active: true });
    let v = spirit(c.state, 'void');
    expect(v).toMatchObject({ active: true, auto: true });
    expect(v.intensity).toBeGreaterThan(0);
    expect(document.querySelector('possessed-root')).not.toBeNull();

    await c.run({ name: 'intensity', id: 'void', intensity: 0.3 });
    v = spirit(c.state, 'void');
    expect(v).toMatchObject({ intensity: 0.3, auto: false });

    await c.run({ name: 'spirit', id: 'void', active: false });
    expect(spirit(c.state, 'void').active).toBe(false);
  });

  it('uses a fallback intensity for spirits with nothing to feed on', async () => {
    const c = make();
    await c.run({ name: 'spirit', id: 'tremor', active: true });
    expect(spirit(c.state, 'tremor')).toMatchObject({ active: true, auto: false, intensity: 0.35 });
  });

  it('togglePossession summons the spirits the audit points to (not the Void), then releases them', async () => {
    document.documentElement.removeAttribute('lang'); // feeds the Scramble
    const c = make();
    await c.run({ name: 'togglePossession' });
    expect(c.state.spirits.filter((s) => s.active).map((s) => s.id)).toEqual(['scramble']);
    const active = c.state.spirits.filter((s) => s.active).map((s) => s.id);
    expect(active).not.toContain('void');
    expect(active.length).toBeGreaterThan(0);
    await c.run({ name: 'togglePossession' });
    expect(c.state.spirits.some((s) => s.active)).toBe(false);
  });

  it('exorcises with the configured tiers, fills the feed and the Grimoire, and undo restores', async () => {
    const c = make();
    const original = document.body.innerHTML;
    await c.run({ name: 'audit' });
    const before = c.state.level!;
    await c.run({ name: 'exorcise' });
    await flush();
    const s = c.state;
    expect(s.level!).toBeLessThan(before);
    expect(s.exorcism).toMatchObject({ running: false, cancelled: false });
    expect(s.grimoire!.fixes.length).toBeGreaterThan(0);
    expect(s.feed.some((f) => f.source === 'prebaked')).toBe(true);
    expect(document.querySelector('[data-hh-id="hero-image"]')!.getAttribute('alt')).toBe('Six lit candles in a dark room');
    expect(JSON.parse(JSON.stringify(s))).toEqual(s); // plain data: safe to send over a port

    await c.run({ name: 'undo' });
    expect(c.state.grimoire).toBeNull();
    expect(document.body.innerHTML).toBe(original);
  });

  it('skips the cloud tier unless the setting allows it', async () => {
    let asked = 0;
    const cloud = { id: 'cloud' as const, available: async () => true,
      describeImage: async () => { asked++; return { text: 'A cloud answer', source: 'cloud' as const }; },
      nameElement: async () => { asked++; return { text: 'Cloud name', source: 'cloud' as const }; } };
    controller = new SeanceController({
      doc: document, speech: new FakeSpeech(),
      settings: { ...DEFAULT_SETTINGS, pacing: 'fast', followRitual: false, cloud: false },
      providers: () => [cloud],
    });
    await controller.run({ name: 'exorcise' });
    expect(asked).toBe(0);
  });

  it('publishes state changes to subscribers, batched', async () => {
    const c = make();
    const seen: SeanceState[] = [];
    c.subscribe((s) => seen.push(s));
    await c.run({ name: 'audit' });
    await flush();
    expect(seen.length).toBeGreaterThan(0);
    expect(seen.at(-1)!.level).toBe(c.state.level);
  });

  it('reports errors in state and rethrows', async () => {
    const c = make();
    c.destroy();
    await expect(c.run({ name: 'audit' })).rejects.toThrow('The séance has ended.');
  });

  it('destroy releases every spirit and removes Possessed from the page', async () => {
    const c = make();
    await c.run({ name: 'spirit', id: 'fog', active: true });
    expect(document.querySelector('possessed-root')).not.toBeNull();
    c.destroy();
    expect(document.querySelector('possessed-root')).toBeNull();
  });
});
