// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { bundleApi, readCommittedApi, API_OUT } from '../../../scripts/build-api';

describe('Vercel function bundle', () => {
  it(`${API_OUT} is up to date with apps/web/server and core prompts`, async () => {
    const fresh = await bundleApi();
    expect(readCommittedApi() === fresh, `${API_OUT} is stale. Run \`pnpm build:api\` and commit it.`).toBe(true);
  }, 30_000);

  it('has no imports, so Vercel cannot miss a file', async () => {
    const code = readCommittedApi();
    expect(code).not.toMatch(/^\s*import\s/m);
    expect(code).not.toMatch(/\brequire\(/);
    expect(code).toContain('export {');
  });

  it('contains no secrets', () => {
    expect(readCommittedApi()).not.toMatch(/gsk_[A-Za-z0-9]{10,}/);
  });

  it('the generated file runs on its own and answers the rewritten routes', async () => {
    const url = new URL('../api/ai.js', import.meta.url).href;
    const mod = (await import(/* @vite-ignore */ url)) as { default: { fetch(r: Request): Promise<Response> } };

    const health = await mod.default.fetch(new Request('https://site.test/api/ai?route=health'));
    expect(health.status).toBe(200);
    expect(await health.json()).toMatchObject({ ok: true });

    const bad = await mod.default.fetch(new Request('https://site.test/api/ai?route=name-element', {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}',
    }));
    expect(bad.status).toBe(400);
  });
});
