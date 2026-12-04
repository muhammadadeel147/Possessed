import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { buildGrimoire } from './report';
import type { Grimoire } from './report';
import { exportMarkdown, htmlDiff } from './export-markdown';
import { exportJson, GRIMOIRE_SCHEMA } from './export-json';
import { DISCLAIMER, ZERO_LEVEL_MESSAGE } from './copy';
import type { FixRecord, ExorcismSummary } from '../exorcism/orchestrator';
import type { AuditResult } from '../audit/axe';

const summary = (over: Partial<ExorcismSummary> = {}): ExorcismSummary => ({
  total: 2, applied: 2, failed: 0, skipped: 0, cancelled: false, levelBefore: 84, levelAfter: 12,
  startedAt: '2026-12-01T10:00:00.000Z', finishedAt: '2026-12-01T10:00:09.000Z', durationMs: 9000, ...over,
});

const records: FixRecord[] = [
  {
    task: { ruleId: 'image-alt', impact: 'critical', wcag: ['1.1.1'], description: 'Images must have alt text', helpUrl: 'https://h/image-alt', selector: 'img' },
    result: {
      ruleId: 'image-alt', selector: '[data-hh-id="hero-image"]', hhId: 'hero-image',
      before: '<img src="/IMG_4821.jpg.svg" data-hh-id="hero-image">',
      after: '<img src="/IMG_4821.jpg.svg" data-hh-id="hero-image" alt="Six lit candles">',
      source: 'prebaked', needsReview: true, note: 'Described: "Six lit candles".', undo: () => {},
    },
  },
  {
    task: { ruleId: 'color-contrast', impact: 'serious', wcag: ['1.4.3'], description: 'Contrast', helpUrl: 'https://h/cc', selector: 'p' },
    result: {
      ruleId: 'color-contrast', selector: 'p.hh-product-desc',
      before: '<p class="hh-product-desc">Hand-poured <b>soy</b> wax.</p>',
      after: '<p class="hh-product-desc" style="color: rgb(118, 118, 118) !important;">Hand-poured <b>soy</b> wax.</p>',
      source: 'rule', needsReview: false, undo: () => {},
    },
  },
];

const finalAudit: AuditResult = {
  duration: 0, url: 'http://x',
  violations: [
    { id: 'region', impact: 'moderate', description: 'Content should be in landmarks', helpUrl: 'https://h/region', wcag: [], lesserHaunting: true,
      nodes: [{ selector: '#hh-shop', html: '<div id="hh-shop">', target: null }] },
    { id: 'label', impact: 'critical', description: 'Form elements must have labels', helpUrl: 'https://h/label', wcag: ['4.1.2'], lesserHaunting: false,
      nodes: [{ selector: 'input', html: '<input>', target: null }] },
  ],
};

function grimoire(over: Partial<ExorcismSummary> = {}, audit: AuditResult | null = finalAudit): Grimoire {
  return buildGrimoire({ url: 'http://localhost/haunted-hollow', title: 'Haunted Hollow', summary: summary(over), records, finalAudit: audit });
}

describe('buildGrimoire', () => {
  it('counts by source and impact and puts WCAG failures before lesser hauntings', () => {
    const g = grimoire();
    expect(g.stats).toMatchObject({ fixes: 2, needsReview: 1 });
    expect(g.stats.bySource).toMatchObject({ prebaked: 1, rule: 1, cloud: 0 });
    expect(g.stats.byImpact).toMatchObject({ critical: 1, serious: 1 });
    expect(g.unresolved.map((u) => u.ruleId)).toEqual(['label', 'region']);
    expect(g.fixes[0]).toMatchObject({ hhId: 'hero-image', wcag: ['1.1.1'] });
    expect(JSON.stringify(g)).not.toContain('undo');
  });
});

describe('htmlDiff', () => {
  it('trims to the changed attribute when only the opening tag changed', () => {
    const d = htmlDiff(records[0]!.result.before, records[0]!.result.after)!;
    expect(d).toContain('+  alt="Six lit candles"');
    expect(d).toContain('   src="/IMG_4821.jpg.svg"');
    expect(d).not.toMatch(/^-.*src=/m);
    expect(d.startsWith('--- before')).toBe(true);
  });

  it('keeps children out of the diff and marks them with …', () => {
    const d = htmlDiff(records[1]!.result.before, records[1]!.result.after)!;
    expect(d).toContain('+  style="color: rgb(118, 118, 118) !important;"');
    expect(d).not.toContain('soy');
    expect(d).toContain('…');
  });

  it('falls back to a whole-line diff when children changed, and null when nothing changed', () => {
    expect(htmlDiff('<p>a</p>', '<p>b</p>')).toContain('+<p>b</p>');
    expect(htmlDiff('<p>a</p>', '<p>a</p>')).toBeNull();
  });
});

describe('exportMarkdown', () => {
  it('has the summary, every fix with its badge and diff, the unresolved list, and ends with the disclaimer', () => {
    const md = exportMarkdown(grimoire());
    expect(md).toContain('**84% possessed** before the exorcism and **12% possessed** after it. 1 spirit remains.');
    expect(md).toContain('| Fixes applied | 2 |');
    expect(md).toContain('### 1. image-alt · critical');
    expect(md).toContain('`data-hh-id="hero-image"`');
    expect(md).toContain('📜 prebaked');
    expect(md).toContain('⚠️ needs human review');
    expect(md).toContain('```diff');
    expect(md).toContain('## Spirits that need a human exorcist');
    expect(md).toContain('**label** (critical, WCAG 4.1.2)');
    expect(md).toContain('**region** (moderate, lesser haunting)');
    expect(md.trimEnd().endsWith(`_${DISCLAIMER}_`)).toBe(true);
  });

  it('uses the zero-level message, never a claim of full accessibility', () => {
    const md = exportMarkdown(grimoire({ levelAfter: 0 }, { violations: [], duration: 0, url: '' }));
    expect(md).toContain(ZERO_LEVEL_MESSAGE);
    expect(md.toLowerCase()).not.toMatch(/100% accessible|fully accessible|completely accessible/);
  });

  it('lists violations resolved by another fix under "Also cleansed"', () => {
    const g = buildGrimoire({
      url: 'u', title: 't', summary: summary(), records, finalAudit,
      indirect: [{
        task: { ruleId: 'link-name', impact: 'serious', wcag: ['2.4.4'], description: '', helpUrl: '', selector: 'a', hhId: 'product-link-1' },
        reason: 'Named by the new alt text of the image inside it.',
      }],
    });
    const md = exportMarkdown(g);
    expect(md).toContain('### Also cleansed');
    expect(md).toContain('`data-hh-id="product-link-1"`');
    expect(md).toContain('Named by the new alt text of the image inside it.');
  });

  it('says when the exorcism was stopped', () => {
    expect(exportMarkdown(grimoire({ cancelled: true }))).toContain('stopped before it finished');
  });

  it('never breaks its code fences, whatever the HTML contains (property)', () => {
    fc.assert(
      fc.property(fc.string(), fc.string(), (a, b) => {
        const g = grimoire();
        g.fixes = [{ ...g.fixes[0]!, before: `<p title="${a}">${a}</p>`, after: `<p title="${b}">${a}</p>` }];
        const md = exportMarkdown(g);
        // Every opening diff fence is closed by a fence of the same length.
        const fences = [...md.matchAll(/^(`{3,})(diff)?$/gm)].map((m) => m[1]!.length);
        return fences.length % 2 === 0 && fences.every((len, i) => i % 2 === 1 || fences[i + 1] === len);
      }),
      { numRuns: 300 },
    );
  });
});

describe('exportJson', () => {
  it('round-trips with a schema tag', () => {
    const g = grimoire();
    const parsed = JSON.parse(exportJson(g));
    expect(parsed.schema).toBe(GRIMOIRE_SCHEMA);
    expect(parsed.fixes).toEqual(g.fixes);
    expect(parsed.levelAfter).toBe(12);
  });
});
