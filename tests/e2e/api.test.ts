import { test, expect } from '@playwright/test';

// Exercises the Vite dev middleware, which runs the same handler as the Vercel function.
test('dev server serves /api/health', async ({ request }) => {
  const res = await request.get('/api/health');
  expect(res.status()).toBe(200);
  const body = await res.json();
  expect(body.ok).toBe(true);
  expect(typeof body.groq).toBe('boolean');
  expect(JSON.stringify(body)).not.toMatch(/gsk_/);
});

test('dev server validates /api/name-element input', async ({ request }) => {
  const res = await request.post('/api/name-element', { data: { html: '' } });
  expect(res.status()).toBe(400);
});
