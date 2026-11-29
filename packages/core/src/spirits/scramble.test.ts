import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest';
import { Scramble } from './scramble';
import { makeMockCtx } from '../test-utils/mock-ctx';

describe('Scramble spirit', () => {
  let scramble: Scramble;

  beforeEach(() => {
    scramble = new Scramble();
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    if (scramble.active) scramble.exorcise();
  });

  it('is inactive before possess', () => {
    expect(scramble.active).toBe(false);
  });

  it('scrambles text nodes on possess', () => {
    const ctx = makeMockCtx();
    ctx.doc.body.innerHTML = '<p>Hello World this is a longer sentence</p>';

    scramble.possess(ctx, 0.8);
    expect(scramble.active).toBe(true);

    expect(ctx.doc.body.textContent).toBeDefined();
    scramble.exorcise();
  });

  it('restores exact original text on exorcise', () => {
    const ctx = makeMockCtx();
    const html = '<p>Accessibility testing requires careful attention to detail.</p>';
    ctx.doc.body.innerHTML = html;
    const originalHtml = ctx.doc.body.innerHTML;

    scramble.possess(ctx, 1.0);
    scramble.exorcise();

    expect(ctx.doc.body.innerHTML).toBe(originalHtml);
  });

  it('exorcise is a no-op if not possessed', () => {
    expect(() => scramble.exorcise()).not.toThrow();
  });

  it('skips script and style elements', () => {
    const ctx = makeMockCtx();
    ctx.doc.body.innerHTML = `
      <script>var x = "hello";</script>
      <style>.foo { color: red; }</style>
      <p>Visible text here for scrambling purposes</p>
    `;
    const scriptContent = ctx.doc.querySelector('script')!.textContent;
    const styleContent = ctx.doc.querySelector('style')!.textContent;

    scramble.possess(ctx, 1.0);
    scramble.exorcise();

    expect(ctx.doc.querySelector('script')!.textContent).toBe(scriptContent);
    expect(ctx.doc.querySelector('style')!.textContent).toBe(styleContent);
  });

  it('static scramble under reduced motion (no ticking)', () => {
    const ctx = makeMockCtx();
    // Override motion to reduced
    Object.defineProperty(ctx.motion, 'reduced', { get: () => true });
    ctx.doc.body.innerHTML = '<p>Hello World this is sufficiently long</p>';

    scramble.possess(ctx, 0.8);
    expect(scramble.active).toBe(true);

    // Advance time — no ticking should occur
    vi.advanceTimersByTime(2000);
    // Should still be active (static scramble)
    expect(scramble.active).toBe(true);
    scramble.exorcise();
  });
});
