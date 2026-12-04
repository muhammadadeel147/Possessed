import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { Cleansing } from './cleansing';
import { Toasts } from './toast';
import { PossessedHost } from './possessed-host';
import type { MotionPolicy } from './motion';
import { banishSpirit, banishedMessage } from '../exorcism/banish';
import { SpiritRegistry } from '../spirits/registry';
import { makeMockCtx } from '../test-utils/mock-ctx';

const motion = (reduced: boolean): MotionPolicy => ({
  reducedMotion: reduced, calmMode: false, reduced, destroy: () => {},
});

function rect(top: number, height = 20): DOMRect {
  return { top, bottom: top + height, left: 10, right: 110, width: 100, height, x: 10, y: top, toJSON: () => ({}) } as DOMRect;
}

let host: PossessedHost;

beforeEach(() => {
  vi.useFakeTimers();
  document.body.innerHTML = '<p id="t">Fixed</p>';
  document.querySelector('possessed-root')?.remove();
  host = new PossessedHost(document);
});

afterEach(() => {
  host.destroy();
  vi.useRealTimers();
});

const outlines = () => Array.from(host.shadow.children).filter((c) => (c as HTMLElement).style?.border?.includes('2px'));

describe('Cleansing', () => {
  it('draws an outline overlay without touching the element, then removes it', () => {
    const el = document.getElementById('t')!;
    el.getBoundingClientRect = () => rect(50);
    const before = el.outerHTML;
    const c = new Cleansing(host, document, motion(false));
    c.after(el);
    expect(outlines()).toHaveLength(1);
    expect(el.outerHTML).toBe(before);
    vi.advanceTimersByTime(950);
    expect(outlines()).toHaveLength(0);
    c.destroy();
  });

  it('under reduced motion shows a static outline for 600 ms and no fade', () => {
    const el = document.getElementById('t')!;
    el.getBoundingClientRect = () => rect(50);
    const c = new Cleansing(host, document, motion(true));
    c.after(el);
    const [box] = outlines() as HTMLElement[];
    expect(box!.style.transition).toBe('');
    expect(box!.style.opacity).toBe('');
    vi.advanceTimersByTime(599);
    expect(outlines()).toHaveLength(1);
    vi.advanceTimersByTime(2);
    expect(outlines()).toHaveLength(0);
    c.destroy();
  });

  it('skips hidden elements', () => {
    const el = document.getElementById('t')!;
    el.getBoundingClientRect = () => ({ ...rect(0), width: 0, height: 0 });
    new Cleansing(host, document, motion(false)).after(el);
    expect(outlines()).toHaveLength(0);
  });

  it('scrolls off-screen elements into view, instantly under reduced motion, and not when follow is off', async () => {
    const el = document.getElementById('t')!;
    el.getBoundingClientRect = () => rect(5000);
    const scroll = vi.fn();
    el.scrollIntoView = scroll;
    const signal = new AbortController().signal;

    await new Cleansing(host, document, motion(true)).before(el, signal);
    expect(scroll).toHaveBeenLastCalledWith(expect.objectContaining({ behavior: 'auto' }));

    const smooth = new Cleansing(host, document, motion(false)).before(el, signal);
    vi.advanceTimersByTime(400);
    await smooth;
    expect(scroll).toHaveBeenLastCalledWith(expect.objectContaining({ behavior: 'smooth' }));

    scroll.mockClear();
    await new Cleansing(host, document, motion(false), { follow: false }).before(el, signal);
    expect(scroll).not.toHaveBeenCalled();
  });

  it('does not scroll elements already in view', async () => {
    const el = document.getElementById('t')!;
    el.getBoundingClientRect = () => rect(10);
    el.scrollIntoView = vi.fn();
    await new Cleansing(host, document, motion(false)).before(el, new AbortController().signal);
    expect(el.scrollIntoView).not.toHaveBeenCalled();
  });
});

describe('Toasts', () => {
  it('shows a polite live region, keeps at most two, and dismisses after 5 s', () => {
    const t = new Toasts(host, document, motion(true));
    t.show('The Fog has been banished');
    t.show('The Drain has been banished');
    t.show('The Tremor has been banished');
    expect(t.messages).toEqual(['The Drain has been banished', 'The Tremor has been banished']);
    expect(host.shadow.querySelector('[aria-live="polite"]')).not.toBeNull();
    vi.advanceTimersByTime(5001);
    expect(t.messages).toEqual([]);
    t.destroy();
  });

  it('pauses while hovered', () => {
    const t = new Toasts(host, document, motion(true));
    t.show('The Void has been banished');
    const el = host.shadow.querySelector('[aria-live] > div') as HTMLElement;
    vi.advanceTimersByTime(2000);
    el.dispatchEvent(new Event('mouseenter'));
    vi.advanceTimersByTime(10_000);
    expect(t.messages).toHaveLength(1);
    t.destroy();
  });
});

describe('banishSpirit', () => {
  it('fades the intensity to zero, then exorcises', async () => {
    vi.useRealTimers();
    const spirits = new SpiritRegistry();
    const seen: number[] = [];
    let active = false;
    spirits.register({
      id: 'tremor', name: 'The Tremor', condition: '', note: '',
      get active() { return active; },
      possess: () => { active = true; },
      setIntensity: (n: number) => { seen.push(n); },
      exorcise: () => { active = false; },
    });
    spirits.possess('tremor', makeMockCtx(), 0.6);
    let clock = 0;
    await banishSpirit(spirits, 'tremor', motion(false), {
      durationMs: 100,
      now: () => clock,
      frame: (cb) => { clock += 25; setTimeout(() => cb(clock), 0); },
    });
    expect(active).toBe(false);
    expect(seen.at(-1)).toBe(0);
    for (let i = 1; i < seen.length; i++) expect(seen[i]!).toBeLessThanOrEqual(seen[i - 1]!);
  });

  it('is instant under reduced motion', async () => {
    const spirits = new SpiritRegistry();
    const setIntensity = vi.fn();
    let active = false;
    spirits.register({
      id: 'fog', name: 'The Fog', condition: '', note: '',
      get active() { return active; },
      possess: () => { active = true; }, setIntensity, exorcise: () => { active = false; },
    });
    spirits.possess('fog', makeMockCtx(), 0.6);
    await banishSpirit(spirits, 'fog', motion(true));
    expect(active).toBe(false);
    expect(setIntensity).not.toHaveBeenCalled();
    expect(banishedMessage('The Fog')).toBe('The Fog has been banished');
  });
});
