/**
 * Regressions found by running the extension on a live Wikipedia article
 * (scripts/real-site-check.ts): the exorcism raised the Possession Level from
 * 97% to 99% by creating nested-interactive and target-size violations.
 */
import { describe, it, expect, beforeEach } from 'vitest';
import { findFakeButtons } from './fake-button';
import { isInlineInText, TargetSizeFixer } from './target-size';

const ctx = { doc: document };

beforeEach(() => {
  document.body.innerHTML = '';
});

describe('findFakeButtons does not nest controls', () => {
  it('skips clickable spans inside links and buttons', () => {
    document.body.innerHTML = `
      <a href="/wiki/x"><span onclick="void 0">inside a link</span></a>
      <button><span onclick="void 0">inside a button</span></button>
      <div role="button"><span onclick="void 0">inside a role=button</span></div>
      <div onclick="void 0" id="real">A real fake button</div>`;
    expect(findFakeButtons(document).map((e) => e.id)).toEqual(['real']);
  });

  it('skips spans whose pointer cursor is only inherited from the parent', () => {
    document.body.innerHTML = '<div style="cursor:pointer" id="parent"><span id="child">Label</span></div>';
    expect(findFakeButtons(document).map((e) => e.id)).not.toContain('child');
  });
});

describe('TargetSizeFixer leaves inline links in running text alone', () => {
  it('treats a link inside a sentence as exempt (WCAG 2.5.8 inline exception)', () => {
    document.body.innerHTML = '<p>Read the <a id="l" href="/x">guide</a> first.</p>';
    const link = document.getElementById('l')!;
    expect(isInlineInText(link)).toBe(true);
    expect(TargetSizeFixer.canFix(link, ctx)).toBe(false);
  });

  it('still fixes a small standalone control', () => {
    document.body.innerHTML = '<div><button id="b">+</button></div>';
    const button = document.getElementById('b')!;
    expect(isInlineInText(button)).toBe(false);
    expect(TargetSizeFixer.canFix(button, ctx)).toBe(true);
  });

  it('still fixes links separated only by punctuation, such as footer lists', () => {
    document.body.innerHTML = '<div><a id="a" href="/a">A</a> · <a href="/b">B</a></div>';
    expect(TargetSizeFixer.canFix(document.getElementById('a')!, ctx)).toBe(true);
  });
});
