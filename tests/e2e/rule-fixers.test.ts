import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

const FIXED_RULES = ['color-contrast', 'label', 'select-name', 'target-size', 'html-has-lang'];

async function nodesByRule(page: import('@playwright/test').Page) {
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  const counts: Record<string, number> = {};
  for (const v of results.violations) counts[v.id] = v.nodes.length;
  return counts;
}

test('rule fixers repair Haunted Hollow home page', async ({ page }) => {
  await page.goto('/haunted-hollow');
  await page.waitForLoadState('networkidle');
  await page.waitForFunction(() => '__possessed' in window);

  const before = await nodesByRule(page);
  console.log('before:', JSON.stringify(before));
  expect(before['color-contrast'] ?? 0).toBeGreaterThan(0);
  expect(before['html-has-lang'] ?? 0).toBeGreaterThan(0);

  const fixes = await page.evaluate(async () => {
    const api = (window as unknown as {
      __possessed: { applyRuleFixers: () => Promise<{ ruleId: string }[]> };
    }).__possessed;
    return (await api.applyRuleFixers()).length;
  });
  expect(fixes).toBeGreaterThan(0);

  const after = await nodesByRule(page);
  console.log('after:', JSON.stringify(after));

  for (const rule of FIXED_RULES) {
    expect(after[rule] ?? 0, `${rule} should have no remaining violations`).toBe(0);
  }
});
