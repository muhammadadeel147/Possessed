import { describe, it, expect, beforeEach, vi } from 'vitest';
import { Exorcism, planTasks } from './orchestrator';
import { EventBus } from './events';
import type { EventMap } from './events';
import { fakeAudit, fakeFixer, registryOf } from './test-fakes';
import { SpiritRegistry } from '../spirits/registry';
import type { Spirit, SpiritId } from '../spirits/types';
import { makeMockCtx } from '../test-utils/mock-ctx';
import { ReportOnlyFixer } from '../fixers/report-only';

const RULES = {
  'image-alt': 'critical',
  'color-contrast': 'serious',
  'link-name': 'serious',
  'target-size': 'serious',
  'heading-order': 'moderate',
} as const;

const audit = vi.fn(async (doc: Document) => fakeAudit(doc, RULES));

function allFixers() {
  return registryOf(
    fakeFixer('image-alt', { attr: 'alt', value: 'described' }),
    fakeFixer('color-contrast'),
    fakeFixer('link-name'),
    fakeFixer('target-size'),
    ReportOnlyFixer,
  );
}

function record(bus: EventBus) {
  const log: string[] = [];
  const types: (keyof EventMap)[] = [
    'exorcism:start', 'fix:start', 'fix:done', 'fix:failed', 'exorcism:progress', 'exorcism:done',
    'level:change', 'spirit:banished', 'spirit:intensity',
  ];
  for (const t of types) bus.on(t, () => log.push(t));
  return log;
}

beforeEach(() => {
  audit.mockClear();
  document.body.innerHTML = '';
});

describe('planTasks', () => {
  it('orders by impact, Void rules first, images before links, and leaves report-only rules for a human', () => {
    document.body.innerHTML =
      '<p id="c" data-bad-color-contrast>x</p>' +
      '<a id="l" href="#" data-bad-link-name></a>' +
      '<button id="t" data-bad-target-size>+</button>' +
      '<img id="i" data-bad-image-alt>' +
      '<h4 id="h" data-bad-heading-order>Hi</h4>';
    const tasks = planTasks(fakeAudit(document, RULES).violations, allFixers(), document);
    // critical image-alt; then serious: link-name (Void) before contrast/target-size; heading-order dropped.
    expect(tasks.map((t) => t.ruleId)).toEqual(['image-alt', 'link-name', 'color-contrast', 'target-size']);
  });

  it('adds fake buttons when a fake-button fixer is registered', () => {
    document.body.innerHTML = '<div id="f" onclick="void 0">Buy</div>';
    const tasks = planTasks([], registryOf(fakeFixer('fake-button')), document);
    expect(tasks).toHaveLength(1);
    expect(tasks[0]).toMatchObject({ ruleId: 'fake-button', impact: 'serious', wcag: ['2.1.1', '4.1.2'] });
  });
});

describe('Exorcism', () => {
  it('emits events in order and reports before/after levels', async () => {
    document.body.innerHTML = '<img id="i" data-bad-image-alt><p id="c" data-bad-color-contrast>x</p>';
    const events = new EventBus();
    const log = record(events);
    const summary = await new Exorcism({ doc: document, fixers: allFixers(), audit, pacingMs: 0, events }).run();

    expect(log).toEqual([
      'exorcism:start',
      'fix:start', 'fix:done', 'exorcism:progress',
      'fix:start', 'fix:done', 'level:change', 'exorcism:progress',
      'exorcism:done',
    ]);
    expect(summary).toMatchObject({ total: 2, applied: 2, failed: 0, skipped: 0, cancelled: false, levelAfter: 0 });
    expect(summary.levelBefore).toBeGreaterThan(0);
    expect(document.querySelector('[data-bad-image-alt]')?.getAttribute('data-bad-image-alt')).toBe('fixed');
  });

  it('re-audits after every batch and at the end', async () => {
    document.body.innerHTML = Array.from({ length: 12 }, (_, i) => `<p id="p${i}" data-bad-color-contrast>x</p>`).join('');
    const events = new EventBus();
    const levels: number[] = [];
    events.on('exorcism:progress', (e) => levels.push(e.level));
    await new Exorcism({ doc: document, fixers: allFixers(), audit, pacingMs: 0, batchSize: 5, events }).run();
    // initial + after 5, 10 and 12
    expect(audit).toHaveBeenCalledTimes(4);
    // the level only changes at batch boundaries, and it falls
    expect(levels[3]).toBe(levels[0]);
    expect(levels[4]!).toBeLessThan(levels[3]!);
    expect(levels.at(-1)).toBe(0);
  });

  it('uses a provided initial audit instead of auditing first', async () => {
    document.body.innerHTML = '<p id="c" data-bad-color-contrast>x</p>';
    const initialAudit = fakeAudit(document, RULES);
    await new Exorcism({ doc: document, fixers: allFixers(), audit, pacingMs: 0, initialAudit }).run();
    expect(audit).toHaveBeenCalledTimes(1); // only the final re-audit
  });

  it('pauses and resumes', async () => {
    document.body.innerHTML = '<p id="a" data-bad-color-contrast>a</p><p id="b" data-bad-color-contrast>b</p><p id="c" data-bad-color-contrast>c</p>';
    const events = new EventBus();
    let starts = 0;
    events.on('fix:start', () => starts++);
    const ex = new Exorcism({ doc: document, fixers: allFixers(), audit, pacingMs: 0, events });
    events.on('fix:done', (e) => { if (e.done === 1) ex.pause(); });
    const done = ex.run();
    await new Promise((r) => setTimeout(r, 30));
    expect(starts).toBe(1);
    expect(ex.isPaused).toBe(true);
    ex.resume();
    const summary = await done;
    expect(starts).toBe(3);
    expect(summary.applied).toBe(3);
  });

  it('cancels mid-run, still measures the level, and reports cancelled', async () => {
    document.body.innerHTML = Array.from({ length: 6 }, (_, i) => `<p id="p${i}" data-bad-color-contrast>x</p>`).join('');
    const events = new EventBus();
    const ex = new Exorcism({ doc: document, fixers: allFixers(), audit, pacingMs: 0, events });
    events.on('fix:done', (e) => { if (e.done === 2) ex.cancel(); });
    const summary = await ex.run();
    expect(summary).toMatchObject({ applied: 2, cancelled: true });
    expect(summary.levelAfter).toBeGreaterThan(0);
    expect(summary.levelAfter).toBeLessThan(summary.levelBefore);
    expect(document.querySelectorAll('[data-bad-color-contrast=""]')).toHaveLength(4);
  });

  it('cancels during a pacing delay without waiting for it', async () => {
    document.body.innerHTML = '<p id="a" data-bad-color-contrast>a</p><p id="b" data-bad-color-contrast>b</p>';
    const ac = new AbortController();
    const events = new EventBus();
    events.on('fix:done', () => ac.abort());
    const t0 = Date.now();
    const summary = await new Exorcism({ doc: document, fixers: allFixers(), audit, pacingMs: 5000, events, signal: ac.signal }).run();
    expect(Date.now() - t0).toBeLessThan(1000);
    expect(summary).toMatchObject({ applied: 1, cancelled: true });
  });

  it('records failures and keeps going', async () => {
    document.body.innerHTML = '<img id="i" data-bad-image-alt><p id="c" data-bad-color-contrast>x</p>';
    const events = new EventBus();
    const failures: string[] = [];
    events.on('fix:failed', (e) => failures.push(e.error));
    const fixers = registryOf(fakeFixer('image-alt', { fail: true }), fakeFixer('color-contrast'));
    const summary = await new Exorcism({ doc: document, fixers, audit, pacingMs: 0, events }).run();
    expect(summary).toMatchObject({ applied: 1, failed: 1 });
    expect(failures).toEqual(['cannot fix image-alt']);
  });

  it('skips a link whose image was given alt text by an earlier fix, and records why', async () => {
    document.body.innerHTML = '<a id="l" href="#" data-hh-id="product-link-1" data-bad-link-name><img id="i" data-bad-image-alt></a>';
    const linkFix = vi.fn();
    const fixers = registryOf(
      fakeFixer('image-alt', { attr: 'alt', value: 'Raven bookends' }),
      fakeFixer('link-name', { onFix: linkFix }),
    );
    const ex = new Exorcism({ doc: document, fixers, audit, pacingMs: 0 });
    const summary = await ex.run();
    expect(summary).toMatchObject({ applied: 1, skipped: 1 });
    expect(linkFix).not.toHaveBeenCalled();
    expect(ex.indirect).toEqual([
      expect.objectContaining({
        task: expect.objectContaining({ ruleId: 'link-name', hhId: 'product-link-1' }),
        reason: 'Named by the new alt text of the image inside it.',
      }),
    ]);
  });

  it('plays the cleansing effect around each fix without touching the element', async () => {
    document.body.innerHTML = '<p id="c" data-bad-color-contrast>x</p>';
    const calls: string[] = [];
    const cleansing = {
      before: async (el: Element) => { calls.push(`before:${el.id}`); },
      after: (el: Element) => { calls.push(`after:${el.id}`); },
    };
    await new Exorcism({ doc: document, fixers: allFixers(), audit, pacingMs: 0, cleansing }).run();
    expect(calls).toEqual(['before:c', 'after:c']);
  });

  it('undoAll reverts every fix in reverse order', async () => {
    document.body.innerHTML = '<img id="i" data-bad-image-alt><p id="c" data-bad-color-contrast>x</p>';
    const original = document.body.innerHTML;
    const ex = new Exorcism({ doc: document, fixers: allFixers(), audit, pacingMs: 0 });
    await ex.run();
    expect(document.body.innerHTML).not.toBe(original);
    expect(await ex.undoAll()).toBe(2);
    expect(document.body.innerHTML).toBe(original);
    expect(ex.fixes).toHaveLength(0);
  });

  it('run() twice returns the same result without fixing twice', async () => {
    document.body.innerHTML = '<p id="c" data-bad-color-contrast>x</p>';
    const ex = new Exorcism({ doc: document, fixers: allFixers(), audit, pacingMs: 0 });
    const [a, b] = await Promise.all([ex.run(), ex.run()]);
    expect(a).toBe(b);
    expect(ex.fixes).toHaveLength(1);
  });
});

describe('Exorcism and spirits', () => {
  function fakeSpirit(id: SpiritId, extra: Partial<Spirit> & { reread?: (el: Element) => boolean } = {}) {
    let active = false;
    const s = {
      id, name: `The ${id}`, condition: '', note: '',
      get active() { return active; },
      possess: () => { active = true; },
      setIntensity: vi.fn(),
      exorcise: () => { active = false; },
      ...extra,
    };
    return s;
  }

  it('weakens active spirits as their violations disappear, and banishes them at zero', async () => {
    document.body.innerHTML = Array.from({ length: 6 }, (_, i) => `<button id="b${i}" data-bad-target-size>+</button>`).join('');
    const spirits = new SpiritRegistry();
    const tremor = fakeSpirit('tremor');
    spirits.register(tremor);
    spirits.possess('tremor', makeMockCtx(), 0.8);

    const events = new EventBus();
    const intensities: number[] = [];
    const banished: SpiritId[] = [];
    events.on('spirit:intensity', (e) => intensities.push(e.intensity));
    events.on('spirit:banished', (e) => banished.push(e.id));
    const onBanish = vi.fn();

    await new Exorcism({ doc: document, fixers: allFixers(), audit, pacingMs: 0, batchSize: 2, events, spirits, onBanish }).run();
    await new Promise((r) => setTimeout(r, 0));

    expect(intensities.length).toBeGreaterThan(0);
    // only ever weakens, never above the user's 0.8
    for (let i = 0; i < intensities.length; i++) {
      expect(intensities[i]!).toBeLessThanOrEqual(i === 0 ? 0.8 : intensities[i - 1]!);
    }
    expect(banished).toEqual(['tremor']);
    expect(onBanish).toHaveBeenCalledWith('tremor');
  });

  it('leaves inactive spirits alone', async () => {
    document.body.innerHTML = '<button id="b" data-bad-target-size>+</button>';
    const spirits = new SpiritRegistry();
    const tremor = fakeSpirit('tremor');
    spirits.register(tremor);
    const onBanish = vi.fn();
    await new Exorcism({ doc: document, fixers: allFixers(), audit, pacingMs: 0, spirits, onBanish }).run();
    expect(tremor.setIntensity).not.toHaveBeenCalled();
    expect(onBanish).not.toHaveBeenCalled();
  });

  it('asks an active Void to re-read each fixed element', async () => {
    document.body.innerHTML = '<img id="i" data-bad-image-alt>';
    const spirits = new SpiritRegistry();
    const reread = vi.fn(() => true);
    spirits.register(fakeSpirit('void', { reread }));
    spirits.possess('void', makeMockCtx(), 1);
    await new Exorcism({ doc: document, fixers: allFixers(), audit, pacingMs: 0, spirits }).run();
    expect(reread).toHaveBeenCalledWith(document.getElementById('i'));

    reread.mockClear();
    document.body.innerHTML = '<img id="j" data-bad-image-alt>';
    await new Exorcism({ doc: document, fixers: allFixers(), audit, pacingMs: 0, spirits, voidReread: false }).run();
    expect(reread).not.toHaveBeenCalled();
  });
});
