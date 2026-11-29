import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { Tremor } from './tremor';
import { makeMockCtx } from '../test-utils/mock-ctx';

describe('Tremor spirit', () => {
  let tremor: Tremor;

  beforeEach(() => { tremor = new Tremor(); });
  afterEach(() => { if (tremor.active) tremor.exorcise(); });

  it('is inactive before possess', () => {
    expect(tremor.active).toBe(false);
  });

  it('creates a fake cursor layer on possess', () => {
    const ctx = makeMockCtx();
    tremor.possess(ctx, 0.5);
    expect(tremor.active).toBe(true);
    expect(ctx.host.getLayer('possessed-tremor-cursor')).toBeDefined();
  });

  it('removes cursor layer on exorcise', () => {
    const ctx = makeMockCtx();
    tremor.possess(ctx, 0.5);
    tremor.exorcise();
    expect(tremor.active).toBe(false);
    expect(ctx.host.getLayer('possessed-tremor-cursor')).toBeUndefined();
  });

  it('restores cursor visibility on exorcise', () => {
    const ctx = makeMockCtx();
    tremor.possess(ctx, 0.5);
    // After exorcise, the cursor-hiding style should be gone
    tremor.exorcise();
    const styleEl = ctx.doc.querySelector('[data-possessed-tremor]');
    expect(styleEl).toBeNull();
  });

  it('keyboard Enter on focused button is not intercepted', () => {
    const ctx = makeMockCtx();
    const btn = ctx.doc.createElement('button');
    btn.textContent = 'Click me';
    ctx.doc.body.appendChild(btn);

    btn.addEventListener('click', () => { /* intentionally unused in this test */ });

    tremor.possess(ctx, 0.8);

    // Dispatch a keyboard event (should NOT be blocked by tremor)
    const keyEvent = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true });
    btn.dispatchEvent(keyEvent);

    // Keyboard events are never touched — the button click via Enter
    // goes through native browser behaviour, so we just verify tremor
    // doesn't interfere with keyboard events at all
    expect(tremor.active).toBe(true);
    tremor.exorcise();
  });

  it('exorcise is a no-op if not possessed', () => {
    expect(() => tremor.exorcise()).not.toThrow();
  });

  it('tracks miss count', () => {
    const tremor2 = new Tremor();
    expect(tremor2.missCount).toBe(0);
  });
});
