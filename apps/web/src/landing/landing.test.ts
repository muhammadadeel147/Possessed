import { describe, it, expect } from 'vitest';
import { bookmarkletCode } from './Bookmarklet';
import { BROKEN_READING, CLEANSED_READING } from './HeroVoid';
import { SPIRITS } from './SpiritCards';
import { siteUrl } from '../site/site-url';
import { GRIMOIRE_EXCERPT } from './grimoire-excerpt';

describe('bookmarklet code', () => {
  it('loads bookmarklet.js from the given origin and toggles when already loaded', () => {
    const code = bookmarkletCode('https://possessed.example');
    expect(code.startsWith('javascript:')).toBe(true);
    expect(code).toContain('"https://possessed.example/bookmarklet.js"');
    expect(code).toContain('__possessedBookmarklet.toggle()');
    expect(code).toContain('Content Security Policy');
  });

  it('is valid JavaScript after the scheme', () => {
    // Parse only; the function is never called.
    expect(() => new Function(bookmarkletCode('https://a.b').slice('javascript:'.length))).not.toThrow();
  });

  it('escapes the origin, so it cannot break out of the string', () => {
    const code = bookmarkletCode('https://a.b"/x');
    expect(code).toContain('"https://a.b\\"/x/bookmarklet.js"');
  });
});

describe('hero Void demo', () => {
  it('reads the same four elements before and after the exorcism', () => {
    expect(BROKEN_READING).toHaveLength(CLEANSED_READING.length);
    expect(BROKEN_READING).toContain('IMG_9154.jpg, image');
    for (const line of CLEANSED_READING) expect(line).toMatch(/, (button|image|link)$/);
  });
});

describe('spirit cards', () => {
  it('has the six spirits, each with a respectful note', () => {
    expect(SPIRITS.map((s) => s.id)).toEqual(['fog', 'drain', 'tunnel', 'scramble', 'tremor', 'void']);
    const copy = SPIRITS.map((s) => `${s.barrier} ${s.note}`).join(' ').toLowerCase();
    for (const banned of ['suffer', 'victim', 'confined', 'the blind', 'the disabled', 'curse']) {
      expect(copy).not.toContain(banned);
    }
  });
});

describe('site URL', () => {
  it('prefers SITE_URL, then the Vercel production domain, then localhost', () => {
    expect(siteUrl({ SITE_URL: 'https://x.dev/', VERCEL_PROJECT_PRODUCTION_URL: 'y.vercel.app' })).toBe('https://x.dev');
    expect(siteUrl({ VERCEL_PROJECT_PRODUCTION_URL: 'y.vercel.app' })).toBe('https://y.vercel.app');
    expect(siteUrl({})).toBe('http://localhost:5173');
  });
});

describe('Grimoire excerpt', () => {
  it('is a real recorded fix with a diff', () => {
    expect(GRIMOIRE_EXCERPT).toMatch(/^### \d+\. image-alt/);
    expect(GRIMOIRE_EXCERPT).toContain('```diff');
    expect(GRIMOIRE_EXCERPT).toContain('needs human review');
  });
});
