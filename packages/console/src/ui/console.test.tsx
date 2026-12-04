import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { FakeSpeech } from '@possessed/core';
import { SeanceConsole } from './SeanceConsole';
import { LocalBackend } from '../backend';
import type { ConsoleBackend } from '../backend';
import type { ConsoleState } from '../types';
import { DEFAULT_SETTINGS } from '../types';

// React 18 act() support in a non-Jest environment.
(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLElement;
let root: Root;
let backend: LocalBackend;

async function render(b: ConsoleBackend) {
  await act(async () => { root.render(<SeanceConsole backend={b} />); });
}

const byText = (text: string, sel = 'button') =>
  [...container.querySelectorAll<HTMLElement>(sel)].find((el) => el.textContent?.trim() === text);

beforeEach(() => {
  document.body.innerHTML = '<main id="page"><img src="/IMG_1.jpg"><button></button></main><div id="console"></div>';
  container = document.getElementById('console')!;
  root = createRoot(container);
  backend = new LocalBackend({ doc: document, speech: new FakeSpeech(), settings: { pacing: 'fast', followRitual: false } });
});

afterEach(async () => {
  await act(async () => root.unmount());
  backend.destroy();
  document.querySelector('possessed-root')?.remove();
});

describe('SeanceConsole', () => {
  it('shows the safety notice and locks the spirits until it is accepted', async () => {
    await render(backend);
    expect(container.textContent).toContain('Before we begin');
    const switches = container.querySelectorAll<HTMLButtonElement>('button[role="switch"]');
    expect(switches.length).toBe(6);
    expect([...switches].every((s) => s.disabled)).toBe(true);

    await act(async () => { byText('Begin in Calm Mode')!.click(); });
    expect(container.textContent).not.toContain('Before we begin');
    expect(backend.getSettings()).toMatchObject({ safetyAccepted: true, calmMode: true });
    expect([...container.querySelectorAll<HTMLButtonElement>('button[role="switch"]')].some((s) => s.disabled)).toBe(false);
  });

  it('has a labelled meter, named switches and sliders, and a polite live region', async () => {
    await render(backend);
    const meter = container.querySelector('[role="meter"]')!;
    expect(meter.getAttribute('aria-labelledby')).toBeTruthy();
    expect(meter.getAttribute('aria-valuetext')).toBe('Not measured yet');
    const names = [...container.querySelectorAll('button[role="switch"]')].map((s) => s.getAttribute('aria-label'));
    expect(names).toEqual(['The Fog', 'The Drain', 'The Tunnel', 'The Scramble', 'The Tremor', 'The Void']);
    const sliders = [...container.querySelectorAll('[role="slider"]')].map((s) => s.getAttribute('aria-label'));
    expect(sliders).toContain('The Void intensity');
    expect(container.querySelector('[aria-live="polite"][role="status"]')).not.toBeNull();
    expect(container.textContent).toContain('This is a rough simulation. It cannot replicate lived experience.');
  });

  it('summons an audit and shows the level', async () => {
    await backend.updateSettings({ safetyAccepted: true });
    await render(backend);
    await act(async () => { byText('Summon audit')!.click(); });
    // Wait for the audit itself, not a fixed delay: axe is slower on CI runners.
    const meter = container.querySelector('[role="meter"]')!;
    const deadline = Date.now() + 10_000;
    while (meter.getAttribute('aria-valuenow') === '0' && Date.now() < deadline) {
      await act(async () => { await new Promise((r) => setTimeout(r, 25)); });
    }
    expect(Number(meter.getAttribute('aria-valuenow'))).toBeGreaterThan(0);
    expect(container.textContent).toMatch(/Last audit: \d+ violations across \d+ rules\./);
  });

  it('shows an empty Grimoire before any exorcism, and the About ethics text', async () => {
    await render(backend);
    const grimoireTab = [...container.querySelectorAll<HTMLElement>('[role="tab"]')].find((t) => t.textContent?.startsWith('Grimoire'))!;
    await act(async () => { grimoireTab.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, button: 0 })); });
    expect(container.textContent).toContain('The Grimoire is empty');

    const about = [...container.querySelectorAll<HTMLElement>('[role="tab"]')].find((t) => t.textContent === 'About')!;
    await act(async () => { about.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, button: 0 })); });
    expect(container.textContent).toContain('This is a simulation, not lived experience.');
    expect(container.textContent?.toLowerCase()).not.toContain('100% accessible');
  });

  it('shows the unsupported-page message', async () => {
    const state: ConsoleState = { connection: { status: 'unsupported', reason: "Chrome pages can't be possessed." }, seance: null };
    const fake: ConsoleBackend = {
      environment: 'extension', version: 'test',
      getState: () => state, subscribe: () => () => {}, command: async () => undefined,
      getSettings: () => DEFAULT_SETTINGS, updateSettings: async () => {}, subscribeSettings: () => () => {},
      voices: () => [],
    };
    await render(fake);
    expect(container.textContent).toContain('This page resists the séance');
    expect(container.textContent).toContain("Chrome pages can't be possessed.");
  });
});
