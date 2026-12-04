import { describe, it, expect, vi } from 'vitest';
import type { SeanceController, SeanceState, Settings } from '@possessed/console';
import { IframeBackend, WEB_DEFAULTS, WEB_SETTINGS_KEY } from './iframe-backend';
import type { StorageLike } from './iframe-backend';
import { findSeanceHost, HOST_KEY } from './bridge';
import { resolveEndpoint, webProviders } from './guest';
import { commandsFor, TOUR_STEPS } from './tour-steps';

class MemoryStore implements StorageLike {
  data = new Map<string, string>();
  getItem(k: string) { return this.data.get(k) ?? null; }
  setItem(k: string, v: string) { this.data.set(k, v); }
}

/** A stand-in for the controller that the iframe hands over. */
function fakeController() {
  const listeners = new Set<(s: SeanceState) => void>();
  const state = { level: 42 } as unknown as SeanceState;
  const c = {
    state,
    settings: null as Settings | null,
    run: vi.fn(async () => 'ran'),
    updateSettings: vi.fn((s: Settings) => { c.settings = s; }),
    subscribe: (cb: (s: SeanceState) => void) => { listeners.add(cb); return () => listeners.delete(cb); },
    emit: (s: SeanceState) => listeners.forEach((cb) => cb(s)),
    listeners,
  };
  return c;
}

describe('IframeBackend', () => {
  it('starts with the web defaults: cloud AI on, same-origin /api', () => {
    const b = new IframeBackend({ storage: new MemoryStore(), onDevice: null });
    expect(b.getSettings()).toEqual(WEB_DEFAULTS);
    expect(b.getSettings().cloud).toBe(true);
    expect(b.getSettings().cloudEndpoint).toBe('/api');
    expect(b.getState().connection.status).toBe('connecting');
  });

  it('becomes ready when the iframe attaches, and follows the controller', () => {
    const b = new IframeBackend({ storage: new MemoryStore(), onDevice: null });
    const c = fakeController();
    const seen: string[] = [];
    b.subscribe((s) => seen.push(s.connection.status));
    b.attach(c as unknown as SeanceController);
    expect(b.getState()).toEqual({ connection: { status: 'ready' }, seance: c.state });
    expect(c.settings).toEqual(WEB_DEFAULTS);
    const next = { level: 7 } as unknown as SeanceState;
    c.emit(next);
    expect(b.getState().seance).toBe(next);
    expect(seen).toEqual(['ready', 'ready']);
  });

  it('forwards commands and rejects them before the store loads', async () => {
    const b = new IframeBackend({ storage: new MemoryStore(), onDevice: null });
    await expect(b.command({ name: 'audit' })).rejects.toThrow(/still loading/);
    const c = fakeController();
    b.attach(c as unknown as SeanceController);
    await expect(b.command({ name: 'audit' })).resolves.toBe('ran');
    expect(c.run).toHaveBeenCalledWith({ name: 'audit' });
  });

  it('detaching unsubscribes and only the current controller can detach', () => {
    const b = new IframeBackend({ storage: new MemoryStore(), onDevice: null });
    const a = fakeController();
    const c = fakeController();
    b.attach(a as unknown as SeanceController);
    b.attach(c as unknown as SeanceController);
    expect(a.listeners.size).toBe(0);
    b.detach(a as unknown as SeanceController);
    expect(b.getState().connection.status).toBe('ready');
    b.detach(c as unknown as SeanceController);
    expect(c.listeners.size).toBe(0);
    expect(b.getState()).toEqual({ connection: { status: 'connecting' }, seance: null });
  });

  it('reports a lost frame only while nothing is attached', () => {
    const b = new IframeBackend({ storage: new MemoryStore(), onDevice: null });
    const c = fakeController();
    b.attach(c as unknown as SeanceController);
    b.lost('gone');
    expect(b.getState().connection.status).toBe('ready');
    b.detach(c as unknown as SeanceController);
    b.lost('gone');
    expect(b.getState().connection).toEqual({ status: 'error', message: 'gone' });
  });

  it('persists settings, validates stored ones and pushes them to the controller', async () => {
    const store = new MemoryStore();
    const b = new IframeBackend({ storage: store, onDevice: null });
    const c = fakeController();
    b.attach(c as unknown as SeanceController);
    await b.updateSettings({ calmMode: true, safetyAccepted: true });
    expect(c.settings?.calmMode).toBe(true);
    expect(JSON.parse(store.data.get(WEB_SETTINGS_KEY)!)).toMatchObject({ calmMode: true, safetyAccepted: true });

    store.setItem(WEB_SETTINGS_KEY, JSON.stringify({ calmMode: 'yes', voiceRate: 99, pacing: 'warp' }));
    const reloaded = new IframeBackend({ storage: store, onDevice: null }).getSettings();
    expect(reloaded.calmMode).toBe(false);
    expect(reloaded.voiceRate).toBe(1.6);
    expect(reloaded.pacing).toBe('normal');

    store.setItem(WEB_SETTINGS_KEY, '{not json');
    expect(new IframeBackend({ storage: store, onDevice: null }).getSettings()).toEqual(WEB_DEFAULTS);
  });

  it('retry returns to connecting and reloads the frame', async () => {
    const onRetry = vi.fn();
    const b = new IframeBackend({ storage: null, onRetry, onDevice: null });
    b.lost('gone');
    await b.retry();
    expect(onRetry).toHaveBeenCalledOnce();
    expect(b.getState().connection.status).toBe('connecting');
  });
});

describe('findSeanceHost', () => {
  it('finds the parent host only from inside a frame', () => {
    const host = { settings: () => WEB_DEFAULTS, attach() {}, detach() {} };
    const parent = { [HOST_KEY]: host } as unknown as Window;
    const child = { parent } as unknown as Window;
    expect(findSeanceHost(child)).toBe(host);
    const top = {} as Window & { parent?: Window };
    top.parent = top;
    expect(findSeanceHost(top)).toBeNull();
    expect(findSeanceHost({ parent: {} } as unknown as Window)).toBeNull();
  });

  it('returns null when the parent is cross-origin', () => {
    const parent = new Proxy({}, { get() { throw new DOMException('Blocked', 'SecurityError'); } });
    expect(findSeanceHost({ parent } as unknown as Window)).toBeNull();
  });
});

describe('web AI tiers', () => {
  it('resolves relative and absolute endpoints', () => {
    expect(resolveEndpoint('/api', 'https://possessed.example')).toBe('https://possessed.example/api');
    expect(resolveEndpoint('https://x.vercel.app/api/', 'https://a.b')).toBe('https://x.vercel.app/api');
    expect(resolveEndpoint('  ', 'https://a.b')).toBe('');
  });

  it('puts prebaked first and adds the cloud only when allowed', () => {
    const on = webProviders({ ...WEB_DEFAULTS, cloud: true }, 'https://a.b').map((p) => p.id);
    expect(on).toEqual(['prebaked', 'on-device', 'cloud']);
    const off = webProviders({ ...WEB_DEFAULTS, cloud: false }, 'https://a.b').map((p) => p.id);
    expect(off).toEqual(['prebaked', 'on-device']);
    const empty = webProviders({ ...WEB_DEFAULTS, cloudEndpoint: '' }, 'https://a.b').map((p) => p.id);
    expect(empty).not.toContain('cloud');
  });
});

describe('ritual tour', () => {
  it('has the five steps in order: Fog, Drain, Tremor, Void, Exorcise', () => {
    expect(TOUR_STEPS.map((s) => s.id)).toEqual(['fog', 'drain', 'tremor', 'void', 'exorcise']);
  });

  it('every step releases the previous spirits first', () => {
    for (const s of TOUR_STEPS) expect(commandsFor(s.id)[0]).toEqual({ name: 'releaseAll' });
  });

  it('summons each step’s spirit, and the last step exorcises', () => {
    expect(commandsFor('fog')).toContainEqual({ name: 'spirit', id: 'fog', active: true });
    expect(commandsFor('drain')).toContainEqual({ name: 'drainMode', mode: 'protanopia' });
    expect(commandsFor('void')).toContainEqual({ name: 'spirit', id: 'void', active: true });
    expect(commandsFor('exorcise').at(-1)).toEqual({ name: 'exorcise' });
  });

  it('copy keeps the barrier as the monster', () => {
    const text = TOUR_STEPS.map((s) => `${s.title} ${s.body}`).join(' ').toLowerCase();
    for (const banned of ['suffer', 'victim', 'confined', 'the blind', 'the disabled']) expect(text).not.toContain(banned);
  });
});
