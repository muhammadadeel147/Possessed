import { test, expect } from '@playwright/test';
import type { Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import prebaked from '../../apps/web/public/prebaked/haunted-hollow.json';

const AI_RULES = ['image-alt', 'button-name', 'link-name'];

async function nodesByRule(page: Page): Promise<Record<string, number>> {
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  return Object.fromEntries(results.violations.map((v) => [v.id, v.nodes.length]));
}

async function exorciseOffline(page: Page, path: string) {
  // No internet: only the local dev server is reachable, so only the prebaked tier can answer.
  await page.route((url) => !/^https?:\/\/(localhost|127\.0\.0\.1)/.test(url.href), (r) => r.abort());
  await page.goto(path);
  await page.waitForLoadState('networkidle');
  await page.waitForFunction(() => '__possessed' in window);

  const before = await nodesByRule(page);
  const fixes = await page.evaluate(async () => {
    const api = (window as unknown as {
      __possessed: { applyAllFixers: () => Promise<{ ruleId: string; source: string; needsReview: boolean }[]> };
    }).__possessed;
    return api.applyAllFixers();
  });
  const after = await nodesByRule(page);
  return { before, after, fixes };
}

test('home: prebaked AI fixes every image, button and link name offline', async ({ page }) => {
  const { before, after, fixes } = await exorciseOffline(page, '/haunted-hollow');
  console.log('before:', JSON.stringify(before), '\nafter:', JSON.stringify(after));

  for (const rule of AI_RULES) {
    expect(before[rule] ?? 0, `${rule} present before`).toBeGreaterThan(0);
    expect(after[rule] ?? 0, `${rule} cleared after`).toBe(0);
  }

  const aiFixes = fixes.filter((f) => AI_RULES.includes(f.ruleId));
  expect(aiFixes.every((f) => f.needsReview)).toBe(true);
  expect(aiFixes.filter((f) => f.source === 'prebaked').length).toBeGreaterThan(10);

  await expect(page.locator('[data-hh-id="hero-image"]')).toHaveAttribute('alt', prebaked['hero-image'].text);
  await expect(page.locator('[data-hh-id="decorative-divider"]')).toHaveAttribute('alt', '');
  await expect(page.locator('[data-hh-id="cart-btn"]')).toHaveAttribute('aria-label', 'Open basket');
});

test('product page: the detail image gets its per-product prebaked alt text', async ({ page }) => {
  const { after } = await exorciseOffline(page, '/haunted-hollow/p/raven-sentinels-bookends');
  for (const rule of AI_RULES) expect(after[rule] ?? 0, `${rule} cleared`).toBe(0);
  await expect(page.locator('[data-hh-id="product-detail-img"]')).toHaveAttribute(
    'alt', prebaked['product-detail-img|DSCF2201.jpg.svg'].text,
  );
  // axe accepts the "+"/"−" text as a name, so the quantity buttons are not flagged and stay untouched.
});

test('without prebaked answers the heuristic still names everything', async ({ page }) => {
  await page.goto('/haunted-hollow');
  await page.waitForLoadState('networkidle');
  await page.waitForFunction(() => '__possessed' in window);
  await page.evaluate(() =>
    (window as unknown as { __possessed: { applyAllFixers: (o: unknown) => Promise<unknown> } })
      .__possessed.applyAllFixers({ usePrebaked: false }),
  );
  const after = await nodesByRule(page);
  for (const rule of AI_RULES) expect(after[rule] ?? 0, `${rule} cleared by heuristic`).toBe(0);
  await expect(page.locator('[data-hh-id="social-instagram"]')).toHaveAttribute('aria-label', 'Instagram');
  await expect(page.locator('[data-hh-id="cart-btn"]')).toHaveAttribute('aria-label', 'Open cart');
  await expect(page.locator('[data-hh-id="wishlist-btn-2"]')).toHaveAttribute('aria-label', 'Add to wishlist');
  await expect(page.locator('[data-hh-id="decorative-divider"]')).toHaveAttribute('alt', '');
  // Each product image is named after its product, not the section heading.
  await expect(page.locator('[data-hh-id="product-img-2"]')).toHaveAttribute('alt', 'Memento Mori Skull Planter');
  await expect(page.locator('[data-hh-id="product-img-6"]')).toHaveAttribute('alt', 'Crystal Oracle Orb');
});
