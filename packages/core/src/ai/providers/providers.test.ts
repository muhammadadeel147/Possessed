import { describe, it, expect, vi } from 'vitest';
import { PrebakedProvider } from './prebaked';
import { OnDeviceProvider } from './on-device';
import type { LanguageModelApi, LanguageModelSession } from './on-device';
import { CloudProvider } from './cloud';
import { HeuristicProvider, humaniseFilename, nameFromTokens, tokenise } from './heuristic';
import { prepareImage } from '../image-prep';
import { KeyValueCache } from '../cache';
import type { ElementRequest, ImageRequest, PreparedImage } from '../types';

const fakeImage: PreparedImage = {
  blob: new Blob(['x'], { type: 'image/jpeg' }), base64: 'eA==', hash: 'h', width: 1, height: 1,
};
const img = (over: Partial<ImageRequest> = {}): ImageRequest => ({
  src: 'https://shop.test/IMG_4821.jpg', inLinkOrButton: false, context: 'ctx',
  getImage: async () => fakeImage, ...over,
});
const el = (over: Partial<ElementRequest> = {}): ElementRequest => ({
  role: 'button', html: '<button></button>', text: '', dataHints: [], classHints: [], iconHints: [],
  context: '', ...over,
});

describe('PrebakedProvider', () => {
  const p = PrebakedProvider.fromMap({
    'hero-image': { kind: 'image', text: 'Six lit candles' },
    'product-detail-img|IMG_9154.jpg.svg': { kind: 'image', text: 'Cream pillar candle' },
    'decorative-divider': { kind: 'image', text: '', decorative: true },
    'cart-btn': { kind: 'name', text: 'Open cart' },
  });

  it('answers by hhId and by hhId|filename', async () => {
    expect((await p.describeImage(img({ hhId: 'hero-image' })))?.text).toBe('Six lit candles');
    expect((await p.describeImage(img({ hhId: 'product-detail-img', src: '/i/IMG_9154.jpg.svg' })))?.text)
      .toBe('Cream pillar candle');
    expect((await p.describeImage(img({ hhId: 'decorative-divider' })))?.decorative).toBe(true);
    expect((await p.nameElement(el({ hhId: 'cart-btn' })))?.text).toBe('Open cart');
  });

  it('returns null for unknown ids, the wrong kind, and no id', async () => {
    expect(await p.describeImage(img({ hhId: 'nope' }))).toBeNull();
    expect(await p.describeImage(img({ hhId: 'cart-btn' }))).toBeNull();
    expect(await p.nameElement(el())).toBeNull();
  });

  it('survives a failed load', async () => {
    const broken = new PrebakedProvider(async () => { throw new Error('offline'); });
    expect(await broken.available()).toBe(false);
    expect(await broken.describeImage(img({ hhId: 'hero-image' }))).toBeNull();
  });
});

function fakeLanguageModel(state: string, reply: string | (() => Promise<string>)) {
  const destroyed: string[] = [];
  const prompts: unknown[] = [];
  const session = (name: string): LanguageModelSession => ({
    prompt: async (input) => {
      prompts.push(input);
      return typeof reply === 'string' ? reply : reply();
    },
    clone: async () => session('clone'),
    destroy: () => destroyed.push(name),
  });
  const api: LanguageModelApi = {
    availability: async () => state,
    create: vi.fn(async () => session('base')),
  };
  return { api, destroyed, prompts };
}

describe('OnDeviceProvider', () => {
  it('never throws and returns null when LanguageModel is missing', async () => {
    const p = new OnDeviceProvider({ api: null });
    expect(await p.available()).toBe(false);
    expect(await p.availability()).toBe('unavailable');
    expect(await p.nameElement(el())).toBeNull();
    expect(await p.downloadModel(() => {})).toBe(false);
  });

  it.each(['downloadable', 'downloading', 'unavailable', 'weird'])('is unusable when %s', async (state) => {
    const { api } = fakeLanguageModel(state, 'Open cart');
    const p = new OnDeviceProvider({ api });
    expect(await p.available()).toBe(false);
    expect(await p.nameElement(el())).toBeNull();
  });

  it('reuses one base session and clones per request', async () => {
    const fake = fakeLanguageModel('available', 'Open cart');
    const p = new OnDeviceProvider({ api: fake.api });
    expect((await p.nameElement(el()))?.text).toBe('Open cart');
    expect((await p.nameElement(el()))?.text).toBe('Open cart');
    expect(fake.api.create).toHaveBeenCalledTimes(1);
    expect(fake.destroyed.filter((d) => d === 'clone')).toHaveLength(2);
    p.destroy();
  });

  it('sends the image blob with the alt prompt', async () => {
    const fake = fakeLanguageModel('available', 'A lit candle');
    const p = new OnDeviceProvider({ api: fake.api });
    expect((await p.describeImage(img()))?.source).toBe('on-device');
    const msg = JSON.stringify(fake.prompts[0]);
    expect(msg).toContain('You write alt text');
    p.destroy();
  });

  it('times out to null', async () => {
    const fake = fakeLanguageModel('available', () => new Promise(() => {}));
    const p = new OnDeviceProvider({ api: fake.api, timeoutMs: 20 });
    expect(await p.nameElement(el())).toBeNull();
    p.destroy();
  });
});

describe('CloudProvider', () => {
  const json = (status: number, body: unknown) =>
    new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

  it('posts to the Worker and maps responses', async () => {
    const fetchFn = vi.fn(async (url: string | URL | Request) =>
      String(url).endsWith('/describe-image')
        ? json(200, { text: 'A lit candle', decorative: false, backend: 'groq' })
        : json(200, { name: 'Open cart', backend: 'workers-ai' }),
    );
    const p = new CloudProvider({ endpoint: 'https://w.test/', fetch: fetchFn as unknown as typeof fetch });
    expect(await p.describeImage(img())).toEqual({ text: 'A lit candle', decorative: false, source: 'cloud' });
    expect(await p.nameElement(el())).toEqual({ text: 'Open cart', source: 'cloud' });
    expect(String(fetchFn.mock.calls[0]![0])).toBe('https://w.test/describe-image');
  });

  it('a 429 marks it exhausted for 10 minutes', async () => {
    let now = 0;
    const fetchFn = vi.fn(async () => json(429, { error: 'cap' }));
    const p = new CloudProvider({ endpoint: 'https://w.test', fetch: fetchFn as unknown as typeof fetch, now: () => now });
    expect(await p.nameElement(el())).toBeNull();
    expect(await p.available()).toBe(false);
    now = 9 * 60_000;
    expect(await p.available()).toBe(false);
    now = 10 * 60_000 + 1;
    expect(await p.available()).toBe(true);
  });

  it('returns null on network errors, bad JSON and missing images', async () => {
    const throws = new CloudProvider({ endpoint: 'https://w.test', fetch: (async () => { throw new Error('x'); }) as unknown as typeof fetch });
    expect(await throws.nameElement(el())).toBeNull();
    const html = new CloudProvider({ endpoint: 'https://w.test', fetch: (async () => new Response('<html>', { status: 200 })) as unknown as typeof fetch });
    expect(await html.nameElement(el())).toBeNull();
    expect(await html.describeImage(img({ getImage: async () => null }))).toBeNull();
  });
});

describe('HeuristicProvider', () => {
  const h = new HeuristicProvider();

  it('humanises meaningful filenames and rejects camera names', () => {
    expect(humaniseFilename('/a/red_running-shoes_02.jpg')).toBe('Red running shoes');
    for (const f of ['IMG_4821.jpg', 'DSC_0042.jpg.svg', 'P1040892.jpg', 'DSCF2201.jpg', 'a1b2c3d4e5f6.png']) {
      expect(humaniseFilename(f)).toBeNull();
    }
  });

  it('marks tiny images, thin dividers and tracking pixels decorative', async () => {
    expect((await h.describeImage(img({ width: 1, height: 1 }))).decorative).toBe(true);
    expect((await h.describeImage(img({ width: 1200, height: 3 }))).decorative).toBe(true);
    expect((await h.describeImage(img({ width: 2, height: 400 }))).decorative).toBe(true);
    expect((await h.describeImage(img({ width: 300, height: 200, nearbyText: 'Orb' }))).decorative).toBeUndefined();
    expect((await h.describeImage(img({ src: 'https://t.test/pixel.gif' }))).decorative).toBe(true);
  });

  it('prefers title, then caption, then filename, then nearby text', async () => {
    expect((await h.describeImage(img({ title: 'Our shop' }))).text).toBe('Our shop');
    expect((await h.describeImage(img({ figcaption: 'Autumn range' }))).text).toBe('Autumn range');
    expect((await h.describeImage(img({ src: '/potion-bottle.png' }))).text).toBe('Potion bottle');
    expect((await h.describeImage(img({ nearbyText: 'Black Amber Pillar Candle' }))).text).toBe('Black Amber Pillar Candle');
    expect((await h.describeImage(img())).text).toBe('Unlabelled image');
  });

  it('names icons from classes, data attributes, svg titles and use hrefs', async () => {
    expect((await h.nameElement(el({ classHints: ['icon-cart'] }))).text).toBe('Open cart');
    expect((await h.nameElement(el({ classHints: ['fa', 'fa-trash'] }))).text).toBe('Delete');
    expect((await h.nameElement(el({ iconHints: ['#icon-magnifier'] }))).text).toBe('Search');
    expect((await h.nameElement(el({ dataHints: ['wishlist-btn-1'] }))).text).toBe('Add to wishlist');
    expect((await h.nameElement(el({ dataHints: ['cart-close-btn'] }))).text).toBe('Close cart');
    expect((await h.nameElement(el({ classHints: ['chevron-left'] }))).text).toBe('Previous');
    expect((await h.nameElement(el({ iconHints: ['menu'] }))).text).toBe('Open menu');
  });

  it('names symbol buttons and links from href', async () => {
    expect((await h.nameElement(el({ text: '+' }))).text).toBe('Increase quantity');
    expect((await h.nameElement(el({ text: '−' }))).text).toBe('Decrease quantity');
    expect((await h.nameElement(el({ role: 'link', href: 'https://www.instagram.com/hh' }))).text).toBe('Instagram');
    expect((await h.nameElement(el({ role: 'link', href: '/haunted-hollow/p/raven-sentinels-bookends' }))).text)
      .toBe('Raven sentinels bookends');
    expect((await h.nameElement(el({ role: 'link', href: '/' }))).text).toBe('Home');
  });

  it('falls back to an honest unlabelled name', async () => {
    expect((await h.nameElement(el())).text).toBe('Unlabelled button');
    expect((await h.nameElement(el({ role: 'link' }))).text).toBe('Unlabelled link');
  });

  it('tokenises camelCase and separators', () => {
    expect(tokenise(['iconShoppingCart', 'btn--close'])).toEqual(['icon', 'shopping', 'cart', 'btn', 'close']);
    expect(nameFromTokens(['social', 'twitter'], 'link')).toBe('X (Twitter)');
  });
});

describe('prepareImage failure paths', () => {
  it('returns null on network error, HTTP error and empty bodies', async () => {
    expect(await prepareImage('https://x.test/a.png', { fetch: async () => { throw new TypeError('CORS'); } })).toBeNull();
    expect(await prepareImage('https://x.test/a.png', { fetch: async () => new Response('', { status: 404 }) })).toBeNull();
    expect(await prepareImage('https://x.test/a.png', { fetch: async () => new Response('') })).toBeNull();
  });

  it('skips huge SVG data URIs without fetching', async () => {
    const fetchFn = vi.fn();
    const big = 'data:image/svg+xml,' + 'a'.repeat(210 * 1024);
    expect(await prepareImage(big, { fetch: fetchFn as never })).toBeNull();
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it('respects the byte cap', async () => {
    const res = new Response(new Uint8Array(2048), { headers: { 'content-type': 'image/png' } });
    expect(await prepareImage('https://x.test/a.png', { fetch: async () => res, maxBytes: 1024 })).toBeNull();
  });
});

describe('KeyValueCache', () => {
  it('round-trips answers through any async store and ignores junk', async () => {
    const backing = new Map<string, unknown>();
    const cache = new KeyValueCache({
      get: async (k) => backing.get(k),
      set: async (k, v) => { backing.set(k, v); },
    });
    await cache.set('k', { text: 'Open cart', source: 'cloud' });
    expect(await cache.get('k')).toEqual({ text: 'Open cart', source: 'cloud' });
    backing.set('possessed-ai:bad', { nope: 1 });
    expect(await cache.get('bad')).toBeNull();
  });
});
