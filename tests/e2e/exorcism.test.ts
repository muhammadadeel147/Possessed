import { test, expect } from '@playwright/test';
import type { Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import plantedBugs from '../../apps/web/src/haunted-hollow/planted-bugs.json';

const WCAG = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];
const DISCLAIMER = 'Automated testing finds only some accessibility issues. Test with real assistive technology and disabled users.';

/**
 * Planted bugs axe cannot detect, so no tool-driven Grimoire can list them.
 * They stay in planted-bugs.json because the Void and a human reviewer still find them.
 */
const NOT_DETECTABLE: Record<string, string> = {
  'click-here-link': 'axe does not judge vague link text like "click here"',
};

interface RitualResult {
  summary: { levelBefore: number; levelAfter: number; applied: number; cancelled: boolean };
  stats: { fixes: number; needsReview: number; bySource: Record<string, number> };
  markdown: string;
  json: string;
}

async function seriousAndCritical(page: Page): Promise<number> {
  const r = await new AxeBuilder({ page }).withTags(WCAG).analyze();
  return r.violations
    .filter((v) => v.impact === 'serious' || v.impact === 'critical')
    .reduce((n, v) => n + v.nodes.length, 0);
}

async function detectedRules(page: Page): Promise<Set<string>> {
  const r = await new AxeBuilder({ page }).withTags([...WCAG, 'best-practice']).analyze();
  return new Set(r.violations.map((v) => v.id));
}

test('full exorcism with prebaked AI only: fixes, level and Grimoire', async ({ page }) => {
  // Offline except the dev server: only the prebaked and heuristic tiers can answer.
  await page.route((url) => !/^https?:\/\/(localhost|127\.0\.0\.1)/.test(url.href), (r) => r.abort());
  await page.goto('/haunted-hollow');
  await page.waitForLoadState('networkidle');
  await page.waitForFunction(() => '__possessed' in window);

  const before = await seriousAndCritical(page);
  const rulesBefore = await detectedRules(page);
  const result = await page.evaluate(() =>
    (window as unknown as { __possessed: { ritual: () => Promise<RitualResult> } }).__possessed.ritual(),
  );
  const after = await seriousAndCritical(page);
  console.log(`serious+critical nodes ${before} → ${after}; level ${result.summary.levelBefore}% → ${result.summary.levelAfter}%; sources ${JSON.stringify(result.stats.bySource)}`);

  expect(before).toBeGreaterThan(0);
  expect((before - after) / before).toBeGreaterThanOrEqual(0.85);
  expect(result.summary.levelBefore).toBeGreaterThan(50);
  expect(result.summary.levelAfter).toBeLessThan(25);
  expect(result.summary.cancelled).toBe(false);

  const md = result.markdown;
  expect(md.trimEnd().endsWith(`_${DISCLAIMER}_`)).toBe(true);
  expect(md.toLowerCase()).not.toMatch(/100% accessible|fully accessible/);
  if (result.summary.levelAfter === 0) expect(md).toContain('No spirits detected by automated checks');
  expect(result.stats.bySource.prebaked).toBeGreaterThan(10);
  expect(md).toContain('📜 prebaked');
  expect(md).toContain('```diff');

  // Every planted home-page bug that axe detects has an entry: by its data-hh-id when
  // the bug sits on an element, otherwise by its rule (e.g. html-has-lang on <html>).
  const missing: string[] = [];
  for (const bug of plantedBugs.filter((b) => b.page === 'home' && b.expectedFix)) {
    if (NOT_DETECTABLE[bug.hhId]) continue;
    if (!rulesBefore.has(bug.axeRule) && bug.hhId !== 'fake-button') continue;
    const onElement = (await page.locator(`[data-hh-id="${bug.hhId}"]`).count()) > 0;
    const listed = onElement ? md.includes(`data-hh-id="${bug.hhId}"`) : md.includes(bug.axeRule);
    if (!listed) missing.push(`${bug.id} ${bug.hhId} (${bug.axeRule})`);
  }
  expect(missing, `planted bugs missing from the Grimoire:\n${missing.join('\n')}`).toEqual([]);

  const json = JSON.parse(result.json);
  expect(json.schema).toBe('possessed-grimoire/1');
  expect(json.fixes.length).toBe(result.stats.fixes);
});

test('the dev Séance panel runs the ritual end to end', async ({ page }) => {
  await page.route((url) => !/^https?:\/\/(localhost|127\.0\.0\.1)/.test(url.href), (r) => r.abort());
  await page.goto('/haunted-hollow?ritual');
  await page.waitForFunction(() => {
    const root = document.querySelector('possessed-root') as unknown as { __shadow?: ShadowRoot } | null;
    return !!root?.__shadow?.querySelector('section[aria-label="Séance dev panel"]');
  });

  // The panel lives in a closed shadow root, so drive it from inside the page.
  const outcome = await page.evaluate(async () => {
    const shadow = (document.querySelector('possessed-root') as unknown as { __shadow: ShadowRoot }).__shadow;
    const byText = (t: string) => [...shadow.querySelectorAll('button')].find((b) => b.textContent?.includes(t))!;
    (shadow.querySelector('#pacing') as HTMLSelectElement).value = 'fast';
    shadow.querySelector('#pacing')!.dispatchEvent(new Event('change', { bubbles: true }));
    byText('Begin Exorcism').click();
    const deadline = Date.now() + 20_000;
    while (byText('Download Grimoire').disabled && Date.now() < deadline) await new Promise((r) => setTimeout(r, 100));
    const meter = shadow.querySelector('[role="meter"]')!;
    return {
      ready: !byText('Download Grimoire').disabled,
      level: Number(meter.getAttribute('aria-valuenow')),
      text: shadow.querySelector('section')!.textContent ?? '',
    };
  });

  expect(outcome.ready).toBe(true);
  expect(outcome.level).toBeLessThan(25);
  expect(outcome.text).toMatch(/fixes, \d+ need human review/);
  expect(outcome.text.toLowerCase()).not.toContain('fully accessible');
});
