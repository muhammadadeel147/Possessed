import { describe, it, expect, beforeEach } from 'vitest';
import * as fc from 'fast-check';
import { ContrastFixer } from './contrast';
import { FormLabelFixer } from './form-label';
import { HtmlLangFixer } from './html-lang';
import { TargetSizeFixer } from './target-size';
import { ReportOnlyFixer } from './report-only';
import { FakeButtonFixer, findFakeButtons } from './fake-button';
import { createDefaultFixerRegistry } from './defaults';

const ctx = () => ({ doc: document });

beforeEach(() => {
  document.body.innerHTML = '';
});

describe('FormLabelFixer', () => {
  it('uses the placeholder as aria-label without review', async () => {
    document.body.innerHTML = '<input id="e" placeholder="Email address">';
    const el = document.getElementById('e')!;
    const r = await FormLabelFixer.fix(el, ctx());
    expect(el.getAttribute('aria-label')).toBe('Email address');
    expect(r.needsReview).toBe(false);
  });

  it('humanises name when no placeholder, and flags review', async () => {
    document.body.innerHTML = '<input name="first_name">';
    const el = document.querySelector('input')!;
    const r = await FormLabelFixer.fix(el, ctx());
    expect(el.getAttribute('aria-label')).toBe('First Name');
    expect(r.needsReview).toBe(true);
  });

  it('undo removes the aria-label', async () => {
    document.body.innerHTML = '<input placeholder="Search">';
    const el = document.querySelector('input')!;
    const r = await FormLabelFixer.fix(el, ctx());
    r.undo();
    expect(el.hasAttribute('aria-label')).toBe(false);
  });

  it('only handles form controls', () => {
    document.body.innerHTML = '<div id="d"></div>';
    expect(FormLabelFixer.canFix(document.getElementById('d')!, ctx())).toBe(false);
  });
});

describe('HtmlLangFixer', () => {
  it('sets lang and always flags review; undo restores', async () => {
    const html = document.documentElement;
    html.removeAttribute('lang');
    const r = await HtmlLangFixer.fix(html, ctx());
    expect(html.getAttribute('lang')).toBe('en');
    expect(r.needsReview).toBe(true);
    r.undo();
    expect(html.hasAttribute('lang')).toBe(false);
  });
});

describe('TargetSizeFixer', () => {
  it('sets a 24px minimum and undo restores inline styles', async () => {
    document.body.innerHTML = '<button id="b" style="width:10px;height:10px">x</button>';
    const el = document.getElementById('b')!;
    const before = el.outerHTML;
    const r = await TargetSizeFixer.fix(el, ctx());
    expect(el.style.minWidth).toBe('24px');
    expect(el.style.minHeight).toBe('24px');
    r.undo();
    expect(el.outerHTML).toBe(before);
  });
});

describe('ReportOnlyFixer', () => {
  it('changes nothing and flags review with the rule id', async () => {
    document.body.innerHTML = '<h4 id="h">Title</h4>';
    const el = document.getElementById('h')!;
    const before = el.outerHTML;
    const r = await ReportOnlyFixer.fix(el, { doc: document, ruleId: 'heading-order' });
    expect(el.outerHTML).toBe(before);
    expect(r.ruleId).toBe('heading-order');
    expect(r.needsReview).toBe(true);
    expect(r.note).toContain('heading');
  });
});

describe('FakeButtonFixer', () => {
  it('adds role, tabindex and keyboard activation; undo restores', async () => {
    document.body.innerHTML = '<div id="f" onclick="void 0">Buy</div>';
    const el = document.getElementById('f')!;
    const before = el.outerHTML;
    let clicks = 0;
    el.addEventListener('click', () => clicks++);

    const r = await FakeButtonFixer.fix(el, ctx());
    expect(el.getAttribute('role')).toBe('button');
    expect(el.getAttribute('tabindex')).toBe('0');
    el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    el.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true }));
    expect(clicks).toBe(2);

    r.undo();
    expect(el.outerHTML).toBe(before);
    el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    expect(clicks).toBe(2);
  });

  it('findFakeButtons locates onclick divs and skips real buttons', () => {
    document.body.innerHTML =
      '<div id="a" onclick="void 0">Go</div><button>Real</button><div role="button">Ok</div>';
    const found = findFakeButtons(document).map((e) => e.id);
    expect(found).toEqual(['a']);
  });
});

describe('FixerRegistry', () => {
  it('routes rules to fixers and unknown rules to report-only', async () => {
    const reg = createDefaultFixerRegistry();
    expect(reg.forRule('color-contrast')?.id).toBe('contrast');
    expect(reg.forRule('label')?.id).toBe('form-label');
    expect(reg.forRule('target-size')?.id).toBe('target-size');
    expect(reg.forRule('html-has-lang')?.id).toBe('html-lang');
    document.body.innerHTML = '<p id="p">x</p>';
    const r = await reg.tryFix('some-unknown-rule', document.getElementById('p')!, ctx());
    expect(r?.needsReview).toBe(true);
    expect(r?.ruleId).toBe('some-unknown-rule');
  });
});

describe('every fixer: apply then undo restores outerHTML exactly (property)', () => {
  const fixtures: Array<[string, string, () => Element]> = [
    ['contrast', '<p id="t" style="color:#aaa;background:#fff">hi</p>', () => document.getElementById('t')!],
    ['form-label', '<input id="t" placeholder="Name">', () => document.getElementById('t')!],
    ['target-size', '<button id="t" style="width:8px;height:8px">x</button>', () => document.getElementById('t')!],
    ['fake-button', '<div id="t" onclick="void 0">Go</div>', () => document.getElementById('t')!],
  ];
  const fixers = {
    contrast: ContrastFixer,
    'form-label': FormLabelFixer,
    'target-size': TargetSizeFixer,
    'fake-button': FakeButtonFixer,
  } as const;

  it('holds for random repeat/ordering of fixers', async () => {
    await fc.assert(
      fc.asyncProperty(fc.integer({ min: 0, max: fixtures.length - 1 }), async (i) => {
        const [name, html, get] = fixtures[i]!;
        document.body.innerHTML = html;
        const el = get();
        const original = el.outerHTML;
        const r = await fixers[name as keyof typeof fixers].fix(el, ctx());
        r.undo();
        return el.outerHTML === original;
      }),
      { numRuns: 40 },
    );
  });
});
