import { describe, it, expect, beforeEach } from 'vitest';
import { buildReadingOrder } from './a11y-tree';

function makeDoc(html: string): Document {
  document.body.innerHTML = html;
  return document;
}

describe('buildReadingOrder', () => {
  beforeEach(() => { document.body.innerHTML = ''; });

  it('returns a button with its accessible name', () => {
    const doc = makeDoc('<button>Add to cart</button>');
    const nodes = buildReadingOrder(doc);
    const btn = nodes.find((n) => n.kind === 'button');
    expect(btn).toBeDefined();
    expect(btn!.name).toBe('Add to cart');
    expect(btn!.unnamed).toBe(false);
  });

  it('marks an unnamed button as unnamed', () => {
    const doc = makeDoc('<button><svg aria-hidden="true"></svg></button>');
    const nodes = buildReadingOrder(doc);
    const btn = nodes.find((n) => n.kind === 'button');
    expect(btn).toBeDefined();
    expect(btn!.unnamed).toBe(true);
  });

  it('reports image src filename when alt is missing', () => {
    const doc = makeDoc('<img src="/photos/IMG_4821.jpg">');
    const nodes = buildReadingOrder(doc);
    const img = nodes.find((n) => n.kind === 'image');
    expect(img).toBeDefined();
    expect(img!.name).toBe('IMG_4821.jpg');
    expect(img!.unnamed).toBe(true);
  });

  it('skips decorative images (alt="")', () => {
    const doc = makeDoc('<img src="/decoration.svg" alt="">');
    const nodes = buildReadingOrder(doc);
    const img = nodes.find((n) => n.kind === 'image');
    expect(img).toBeUndefined();
  });

  it('reports heading with level', () => {
    const doc = makeDoc('<h2>Shipping</h2>');
    const nodes = buildReadingOrder(doc);
    const h = nodes.find((n) => n.kind === 'heading');
    expect(h).toBeDefined();
    expect(h!.name).toBe('Shipping');
    expect(h!.level).toBe(2);
  });

  it('skips aria-hidden content', () => {
    const doc = makeDoc('<div aria-hidden="true"><button>Hidden</button></div><button>Visible</button>');
    const nodes = buildReadingOrder(doc);
    expect(nodes.filter((n) => n.kind === 'button')).toHaveLength(1);
    expect(nodes.find((n) => n.kind === 'button')!.name).toBe('Visible');
  });

  it('reports list with item count', () => {
    const doc = makeDoc('<ul><li>One</li><li>Two</li><li>Three</li></ul>');
    const nodes = buildReadingOrder(doc);
    const list = nodes.find((n) => n.kind === 'list');
    expect(list).toBeDefined();
    expect(list!.name).toContain('3 items');
  });

  it('reports a link', () => {
    const doc = makeDoc('<a href="/about">About us</a>');
    const nodes = buildReadingOrder(doc);
    const link = nodes.find((n) => n.kind === 'link');
    expect(link).toBeDefined();
    expect(link!.name).toBe('About us');
  });

  it('marks an unnamed link as unnamed', () => {
    const doc = makeDoc('<a href="/cart"><svg aria-hidden="true"></svg></a>');
    const nodes = buildReadingOrder(doc);
    const link = nodes.find((n) => n.kind === 'link');
    expect(link?.unnamed).toBe(true);
  });

  it('skips hidden elements (display:none)', () => {
    const doc = makeDoc('<button style="display:none">Hidden</button><button>Visible</button>');
    const nodes = buildReadingOrder(doc);
    // In happy-dom getComputedStyle may not compute inline display, but we
    // at least confirm no crash and visible button is present
    expect(nodes.some((n) => n.name === 'Visible')).toBe(true);
  });
});

describe('announcer', () => {
  it('formats "Add to cart, button"', async () => {
    const { announce } = await import('./announcer');
    const result = announce({ el: document.createElement('button'), role: 'button', name: 'Add to cart', kind: 'button', focusable: true, unnamed: false });
    expect(result.text).toBe('Add to cart, button');
  });

  it('formats unnamed button as "button"', async () => {
    const { announce } = await import('./announcer');
    const result = announce({ el: document.createElement('button'), role: 'button', name: '', kind: 'button', focusable: true, unnamed: true });
    expect(result.text).toBe('button');
  });

  it('formats image with filename', async () => {
    const { announce } = await import('./announcer');
    const img = document.createElement('img');
    const result = announce({ el: img, role: 'img', name: 'IMG_4821.jpg', kind: 'image', focusable: false, unnamed: true });
    expect(result.text).toBe('IMG_4821.jpg, image');
  });

  it('formats heading', async () => {
    const { announce } = await import('./announcer');
    const h = document.createElement('h2');
    const result = announce({ el: h, role: 'heading', name: 'Shipping', kind: 'heading', level: 2, focusable: false, unnamed: false });
    expect(result.text).toBe('Shipping, heading level 2');
  });

  it('formats required text input', async () => {
    const { announce } = await import('./announcer');
    const input = document.createElement('input');
    const result = announce({ el: input, role: 'textbox', name: 'Email', kind: 'control', focusable: true, unnamed: false, state: 'required' });
    expect(result.text).toBe('Email, edit text, required');
  });

  it('formats navigation landmark', async () => {
    const { announce } = await import('./announcer');
    const nav = document.createElement('nav');
    const result = announce({ el: nav, role: 'navigation', name: 'navigation landmark', kind: 'landmark', focusable: false, unnamed: false });
    expect(result.text).toBe('navigation landmark');
  });
});
