import { describe, it, expect, vi } from 'vitest';
import * as fc from 'fast-check';
import { RpcEndpoint, RpcClosedError } from './rpc';
import type { Wire } from './rpc';

/** Two endpoints wired back to back, delivering asynchronously like a real port. */
function pair(timeoutMs = 1000) {
  let a!: RpcEndpoint;
  let b!: RpcEndpoint;
  const deliver = (to: () => RpcEndpoint) => (m: Wire) => queueMicrotask(() => to().receive(structuredClone(m)));
  a = new RpcEndpoint(deliver(() => b), timeoutMs);
  b = new RpcEndpoint(deliver(() => a), timeoutMs);
  return { a, b };
}

describe('RpcEndpoint', () => {
  it('answers requests, including async handlers', async () => {
    const { a, b } = pair();
    b.handle('add', (p) => (p as number[]).reduce((x, y) => x + y, 0));
    b.handle('later', async (p) => { await new Promise((r) => setTimeout(r, 5)); return `got ${p}`; });
    expect(await a.request('add', [1, 2, 3])).toBe(6);
    expect(await a.request('later', 'x')).toBe('got x');
  });

  it('carries handler errors and unknown methods back as rejections', async () => {
    const { a, b } = pair();
    b.handle('boom', () => { throw new Error('the candle went out'); });
    await expect(a.request('boom')).rejects.toThrow('the candle went out');
    await expect(a.request('nope')).rejects.toThrow('Unknown method: nope');
  });

  it('times out, and timeout 0 waits for long work', async () => {
    const { a, b } = pair(30);
    b.handle('slow', () => new Promise((r) => setTimeout(() => r('done'), 80)));
    await expect(a.request('slow')).rejects.toThrow('timed out after 30 ms');
    expect(await a.request('slow', undefined, 0)).toBe('done');
  });

  it('delivers events to listeners and survives a throwing listener', async () => {
    const { a, b } = pair();
    const got: unknown[] = [];
    b.on('state', () => { throw new Error('bad listener'); });
    b.on('state', (p) => got.push(p));
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    a.emit('state', { level: 42 });
    await new Promise((r) => setTimeout(r, 0));
    expect(got).toEqual([{ level: 42 }]);
    err.mockRestore();
  });

  it('ignores malformed and foreign messages', () => {
    const post = vi.fn();
    const e = new RpcEndpoint(post);
    for (const m of [null, 1, 'x', {}, { kind: 'request' }, { kind: 'reply', id: 'x' }, { type: 'chrome-thing' }]) e.receive(m);
    expect(post).not.toHaveBeenCalled();
  });

  it('close() rejects pending requests and refuses new ones', async () => {
    const e = new RpcEndpoint(() => {});
    const pending = e.request('never');
    e.close('Panel closed');
    await expect(pending).rejects.toBeInstanceOf(RpcClosedError);
    await expect(e.request('again')).rejects.toBeInstanceOf(RpcClosedError);
  });

  it('a throwing post (dead port) closes the endpoint instead of hanging', async () => {
    const e = new RpcEndpoint(() => { throw new Error('Attempting to use a disconnected port object'); });
    await expect(e.request('x')).rejects.toBeInstanceOf(RpcClosedError);
    expect(e.isClosed).toBe(true);
  });

  it('matches every reply to its own request, whatever order they finish in (property)', async () => {
    await fc.assert(
      fc.asyncProperty(fc.array(fc.integer({ min: 0, max: 20 }), { minLength: 1, maxLength: 20 }), async (delays) => {
        const { a, b } = pair();
        b.handle('echo', (p) => {
          const { i, d } = p as { i: number; d: number };
          return new Promise((r) => setTimeout(() => r(i), d));
        });
        const results = await Promise.all(delays.map((d, i) => a.request('echo', { i, d })));
        return results.every((v, i) => v === i);
      }),
      { numRuns: 40 },
    );
  });
});
