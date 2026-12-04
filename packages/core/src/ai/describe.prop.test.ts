/**
 * TieredAi tests.
 * PROPERTY: when every non-heuristic tier fails randomly (throws, returns null,
 * returns garbage, or is unavailable), TieredAi still returns a usable answer.
 */

import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { TieredAi } from './describe';
import { MemoryCache } from './cache';
import { GENERIC_WORDS, NAME_MAX, ALT_MAX } from './prompts';
import type { AiAnswer, AiProvider, AiSource, ElementRequest, ImageRequest } from './types';
import { runs } from '../test-support/runs';

const imageReq = (over: Partial<ImageRequest> = {}): ImageRequest => ({
  src: 'https://shop.test/IMG_4821.jpg', inLinkOrButton: false, context: 'Page: Shop',
  getImage: async () => null, ...over,
});
const elementReq = (over: Partial<ElementRequest> = {}): ElementRequest => ({
  role: 'button', html: '<button></button>', text: '', dataHints: [], classHints: [], iconHints: [],
  context: '', ...over,
});

type Behaviour = 'throw' | 'null' | 'generic' | 'empty' | 'unavailable' | 'availableThrows';

function failing(id: Exclude<AiSource, 'heuristic'>, b: Behaviour): AiProvider {
  const answer = async (): Promise<AiAnswer | null> => {
    if (b === 'throw') throw new Error('boom');
    if (b === 'null') return null;
    if (b === 'generic') return { text: 'Image', source: id };
    return { text: '   ', source: id };
  };
  return {
    id,
    available: async () => {
      if (b === 'availableThrows') throw new Error('nope');
      return b !== 'unavailable';
    },
    describeImage: answer,
    nameElement: answer,
  };
}

function ok(id: Exclude<AiSource, 'heuristic'>, text: string): AiProvider & { calls: number } {
  const p = {
    id, calls: 0,
    available: async () => true,
    describeImage: async () => { p.calls++; return { text, source: id }; },
    nameElement: async () => { p.calls++; return { text, source: id }; },
  };
  return p;
}

const behaviour = fc.constantFrom<Behaviour>('throw', 'null', 'generic', 'empty', 'unavailable', 'availableThrows');

describe('TieredAi property', () => {
  it('always returns a usable answer when other tiers fail randomly', async () => {
    await fc.assert(
      fc.asyncProperty(behaviour, behaviour, behaviour, fc.boolean(), fc.string(), async (a, b, c, isImage, hint) => {
        const ai = new TieredAi({
          providers: [failing('prebaked', a), failing('on-device', b), failing('cloud', c)],
        });
        const res = isImage
          ? await ai.describeImage(imageReq({ src: `https://x.test/${encodeURIComponent(hint)}.png` }))
          : await ai.nameElement(elementReq({ dataHints: [hint] }));
        if (res.source !== 'heuristic') return false;
        if (res.decorative) return isImage;
        const lower = res.text.toLowerCase();
        return (
          res.text.length > 0 &&
          res.text.length <= (isImage ? ALT_MAX : NAME_MAX) &&
          !GENERIC_WORDS.includes(lower)
        );
      }),
      { numRuns: runs(400) },
    );
  });
});

describe('TieredAi ordering and cache', () => {
  it('clear icon hints beat the AI (real Groq said "Add to Basket" for a wishlist heart)', async () => {
    const cloud = ok('cloud', 'Add to Basket');
    const ai = new TieredAi({ providers: [cloud] });
    const res = await ai.nameElement(elementReq({ classHints: ['hh-wishlist-btn'] }));
    expect(res).toMatchObject({ text: 'Add to wishlist', source: 'heuristic' });
    expect(cloud.calls).toBe(0);
  });

  it('prebaked still wins over confident hints', async () => {
    const prebaked = ok('prebaked', 'Add Skull Planter to wishlist');
    const ai = new TieredAi({ providers: [prebaked, ok('cloud', 'x')] });
    expect((await ai.nameElement(elementReq({ classHints: ['icon-heart'] }))).source).toBe('prebaked');
  });

  it('thin dividers are decorative and never sent to the AI', async () => {
    const cloud = ok('cloud', 'Black Amber Pillar Candle product card');
    const ai = new TieredAi({ providers: [cloud] });
    const res = await ai.describeImage(imageReq({ width: 1200, height: 3 }));
    expect(res).toMatchObject({ decorative: true, text: '', source: 'heuristic' });
    expect(cloud.calls).toBe(0);
  });

  it('elements with no clear hint still go to the AI', async () => {
    const cloud = ok('cloud', 'Open account settings');
    const ai = new TieredAi({ providers: [cloud] });
    expect((await ai.nameElement(elementReq({ classHints: ['btn', 'btn-ghost'] }))).source).toBe('cloud');
  });

  it('uses the first tier with a good answer and skips later tiers', async () => {
    const onDevice = ok('on-device', 'Open cart');
    const cloud = ok('cloud', 'Cart thing');
    const ai = new TieredAi({ providers: [failing('prebaked', 'null'), onDevice, cloud] });
    const res = await ai.nameElement(elementReq());
    expect(res).toMatchObject({ text: 'Open cart', source: 'on-device', cached: false });
    expect(cloud.calls).toBe(0);
  });

  it('falls through a generic answer to the next tier', async () => {
    const ai = new TieredAi({ providers: [failing('on-device', 'generic'), ok('cloud', 'Open search')] });
    expect((await ai.nameElement(elementReq())).source).toBe('cloud');
  });

  it('skips disabled tiers (cloud opt-out)', async () => {
    const cloud = ok('cloud', 'Open search');
    const ai = new TieredAi({ providers: [cloud], disabled: ['cloud'] });
    const res = await ai.nameElement(elementReq({ dataHints: ['search-btn'] }));
    expect(res.source).toBe('heuristic');
    expect(res.text).toBe('Search');
    expect(cloud.calls).toBe(0);
  });

  it('serves repeat requests from the cache with the original source', async () => {
    const cloud = ok('cloud', 'A lit pillar candle');
    const ai = new TieredAi({ providers: [cloud], cache: new MemoryCache() });
    await ai.describeImage(imageReq());
    const again = await ai.describeImage(imageReq());
    expect(again).toMatchObject({ source: 'cloud', cached: true, text: 'A lit pillar candle' });
    expect(cloud.calls).toBe(1);
  });

  it('does not cache heuristic answers', async () => {
    const cache = new MemoryCache();
    const ai = new TieredAi({ providers: [], cache });
    await ai.nameElement(elementReq({ dataHints: ['cart-btn'] }));
    const res = await ai.nameElement(elementReq({ dataHints: ['cart-btn'] }));
    expect(res.cached).toBe(false);
  });
});
