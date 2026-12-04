import { describe, it, expect, beforeEach } from 'vitest';
import * as fc from 'fast-check';
import { createAccessibleNameFixer, createImageAltFixer } from './ai-fixers';
import { TieredAi } from '../ai/describe';
import { PrebakedProvider } from '../ai/providers/prebaked';
import { buildElementRequest, buildImageRequest, nearestHeading } from './ai-context';

const prebaked = PrebakedProvider.fromMap({
  'hero-image': { kind: 'image', text: 'Six lit ivory pillar candles on a dark table' },
  'decorative-divider': { kind: 'image', text: '', decorative: true },
  'cart-btn': { kind: 'name', text: 'Open cart' },
});
const ai = () => new TieredAi({ providers: [prebaked] });
const noFetch = async () => null;
const ctx = { doc: document };

beforeEach(() => {
  document.body.innerHTML = '';
});

describe('image alt fixer', () => {
  it('applies prebaked alt text and flags review', async () => {
    document.body.innerHTML = '<img data-hh-id="hero-image" src="/IMG_4821.jpg.svg">';
    const imgEl = document.querySelector('img')!;
    const r = await createImageAltFixer({ ai: ai(), prepare: noFetch }).fix(imgEl, ctx);
    expect(imgEl.getAttribute('alt')).toBe('Six lit ivory pillar candles on a dark table');
    expect(r).toMatchObject({ source: 'prebaked', needsReview: true, hhId: 'hero-image', ruleId: 'image-alt' });
  });

  it('marks decorative images with alt=""', async () => {
    document.body.innerHTML = '<img data-hh-id="decorative-divider" src="/IMG_4821.jpg.svg">';
    const imgEl = document.querySelector('img')!;
    await createImageAltFixer({ ai: ai(), prepare: noFetch }).fix(imgEl, ctx);
    expect(imgEl.getAttribute('alt')).toBe('');
  });

  it('falls back to the heuristic with nearby text', async () => {
    document.body.innerHTML =
      '<article><a href="/p/x"><img src="/DSC_0042.jpg.svg"></a><p>Midnight Elixir Potion Bottle</p></article>';
    const imgEl = document.querySelector('img')!;
    const r = await createImageAltFixer({ ai: ai(), prepare: noFetch }).fix(imgEl, ctx);
    expect(r.source).toBe('heuristic');
    expect(imgEl.getAttribute('alt')).toBe('Midnight Elixir Potion Bottle');
  });

  it('uses the product name, not the section heading, for images in a product card', async () => {
    // Same structure as Haunted Hollow: the image link has a "product" class and no text.
    document.body.innerHTML =
      '<section><h4>Featured Collection</h4><div class="hh-grid">' +
      '<article class="hh-product-card"><a class="hh-product-img-link" href="/p/orb"><img src="/IMG_3317.jpg.svg"></a>' +
      '<div class="hh-product-info"><p class="hh-product-name">Crystal Oracle Orb</p><p>Borosilicate glass.</p></div>' +
      '</article></div></section>';
    const imgEl = document.querySelector('img')!;
    const req = buildImageRequest(imgEl, noFetch);
    expect(req.nearbyText).toBe('Crystal Oracle Orb');
    expect(req.context).toContain('Crystal Oracle Orb');
    await createImageAltFixer({ ai: ai(), prepare: noFetch }).fix(imgEl, ctx);
    expect(imgEl.getAttribute('alt')).toBe('Crystal Oracle Orb');
  });

  it('uses aria-label for role="img"', async () => {
    document.body.innerHTML = '<div role="img" title="Moon phases chart"></div>';
    const div = document.querySelector('div')!;
    await createImageAltFixer({ ai: ai(), prepare: noFetch }).fix(div, ctx);
    expect(div.getAttribute('aria-label')).toBe('Moon phases chart');
  });
});

describe('accessible name fixer', () => {
  it('applies prebaked names', async () => {
    document.body.innerHTML = '<button data-hh-id="cart-btn"><svg></svg></button>';
    const b = document.querySelector('button')!;
    const r = await createAccessibleNameFixer({ ai: ai() }).fix(b, { doc: document, ruleId: 'button-name' });
    expect(b.getAttribute('aria-label')).toBe('Open cart');
    expect(r).toMatchObject({ source: 'prebaked', ruleId: 'button-name', needsReview: true });
  });

  it('names social links from the href', async () => {
    document.body.innerHTML = '<a href="https://x.com/hh"><svg></svg></a>';
    const a = document.querySelector('a')!;
    await createAccessibleNameFixer({ ai: ai() }).fix(a, ctx);
    expect(a.getAttribute('aria-label')).toBe('X (Twitter)');
  });

  it('uses value for input buttons', async () => {
    document.body.innerHTML = '<input type="submit" class="icon-search">';
    const input = document.querySelector('input')!;
    await createAccessibleNameFixer({ ai: ai() }).fix(input, ctx);
    expect(input.getAttribute('value')).toBe('Search');
  });
});

describe('context builders', () => {
  it('collect hints and the nearest heading', () => {
    document.body.innerHTML =
      '<section><h2>Featured</h2><div class="card"><button class="icon-heart" data-hh-id="w1" title="">' +
      '<svg><title>Favourite</title><use href="#heart"></use></svg></button></div></section>';
    const b = document.querySelector('button')!;
    const req = buildElementRequest(b);
    expect(req.role).toBe('button');
    expect(req.classHints).toContain('icon-heart');
    expect(req.dataHints).toContain('w1');
    expect(req.iconHints).toEqual(expect.arrayContaining(['Favourite', '#heart']));
    expect(nearestHeading(b)).toBe('Featured');
    expect(req.title).toBeUndefined();
  });

  it('builds image requests with a lazy, memoised image loader', async () => {
    document.body.innerHTML = '<figure><img src="/a.png"><figcaption>Our shop</figcaption></figure>';
    let calls = 0;
    const req = buildImageRequest(document.querySelector('img')!, async () => { calls++; return null; });
    expect(req.figcaption).toBe('Our shop');
    expect(req.context.length).toBeLessThanOrEqual(600);
    expect(calls).toBe(0);
    await req.getImage();
    await req.getImage();
    expect(calls).toBe(1);
  });
});

describe('AI fixers: apply then undo restores outerHTML exactly (property)', () => {
  const fixtures = [
    '<img id="t" src="/IMG_1.jpg">',
    '<img id="t" src="/IMG_1.jpg" alt="old">',
    '<img id="t" data-hh-id="decorative-divider" src="/d.svg">',
    '<button id="t"><svg></svg></button>',
    '<button id="t" aria-label="">x</button>',
    '<a id="t" href="https://instagram.com/x"></a>',
    '<input id="t" type="button">',
    '<div id="t" role="img"></div>',
  ];

  it('holds for every fixture', async () => {
    await fc.assert(
      fc.asyncProperty(fc.integer({ min: 0, max: fixtures.length - 1 }), fc.boolean(), async (i, useImage) => {
        document.body.innerHTML = fixtures[i]!;
        const target = document.getElementById('t')!;
        const original = target.outerHTML;
        const fixer = useImage
          ? createImageAltFixer({ ai: ai(), prepare: noFetch })
          : createAccessibleNameFixer({ ai: ai() });
        const r = await fixer.fix(target, ctx);
        r.undo();
        return target.outerHTML === original;
      }),
      { numRuns: 60 },
    );
  });
});
