# Design Document

## Overview

Haunted Hollow is a React sub-app mounted at `/haunted-hollow/*` in `apps/web`. It is loaded lazily (`App.tsx`), so the landing page does not carry it. Its look is independent of Possessed's design system. Its markup is deliberately wrong in 37 documented ways. The bug list lives in `planted-bugs.json` so that tests, the fixers and the prebaked-answer script can refer to bugs by id.

## Architecture

```
App.tsx  ──  <Route path="/haunted-hollow/*"> ──►  HauntedHollow.tsx
                                                    ├─ demo banner (accessible)
                                                    ├─ HHHeader  (cart, search, wishlist icon buttons)
                                                    ├─ <Routes>
                                                    │    "/"          → pages/HHHome.tsx
                                                    │    "/p/:slug"   → pages/HHProduct.tsx
                                                    │    "/checkout"  → pages/HHCheckout.tsx
                                                    ├─ HHFooter
                                                    └─ HHCartDrawer  (open state held in HauntedHollow)
```

Static data comes from `products.ts`. Styles are in `haunted-hollow.css`, imported only by `HauntedHollow.tsx`.

## Components and Interfaces

Files under `apps/web/src/haunted-hollow/`:

- `HauntedHollow.tsx`: `export function HauntedHollow()`. Holds `cartOpen` state, renders the banner and routes, and runs the `lang` effect (see Error Handling). It also holds three effects added in later stages: a DEV-only `installDevHook`, an optional `?ritual` dev panel (`dev-ritual-panel.tsx`), and a hand-off to the Séance console when it runs inside the `/seance` iframe.
- `components/HHHeader.tsx`, `HHFooter.tsx`, `HHCartDrawer.tsx`. The drawer takes `{ open: boolean; onClose: () => void }`. The header takes `onCartOpen`.
- `pages/HHHome.tsx`, `HHProduct.tsx`, `HHCheckout.tsx`.
- `products.ts`: `interface Product { slug; name; price; image; description; longDescription; category }` and `export const products: Product[]`. Slugs include `black-amber-pillar-candle`.

Public assets: `public/haunted-hollow/images/*.jpg.svg` (seven files, for example `IMG_4821.jpg.svg`, `DSC_0042.jpg.svg`).

## Data Models

`planted-bugs.json` entry:

```ts
{ id: 'bug-01'; hhId: 'hero-image'; axeRule: string;
  page: 'home' | 'product' | 'checkout';
  description: string; expectedFix: string }
```

Counts by `axeRule`: `button-name` 9, `image-alt` 8, `color-contrast` 5, `label` 5, `link-name` 4, `target-size` 2, `region` 2, `html-has-lang` 1, `heading-order` 1. Total 37.

Bugs that apply to many elements by CSS class, or to page structure, have a `hhId` but no single `data-hh-id` element: `body-copy-contrast`, `price-contrast`, `placeholder-label-contrast`, `product-detail-contrast`, `footer-links`, `heading-jump`, `content-no-landmark`, `nav-no-landmark`, `html-no-lang`, and `carousel-contrast` (see Deviations). The e2e test lists these in a `noExplicitElement` set.

## Error Handling

- Unknown product slug and unknown routes: handled by the app's router; the store defines no extra error UI.
- `lang`: the effect in `HauntedHollow.tsx` stores `document.documentElement.getAttribute('lang')`, removes the attribute, and in its cleanup restores the stored value, or removes the attribute again if there was none.
- The dev hook is guarded by `import.meta.env.DEV`, so production builds carry no hook.

## Testing Strategy

`tests/e2e/haunted-hollow.test.ts` (Playwright, `@axe-core/playwright`):

- "home page has ≥ 35 violation nodes": WCAG A/AA tags, sums `nodes.length` over all violations. The build log records 43 nodes.
- "every planted axe rule appears on the home page": asserts the seven rules `image-alt`, `button-name`, `link-name`, `color-contrast`, `html-has-lang`, `heading-order`, `region`, plus one label-related or structural rule.
- "product detail page has accessibility violations" and "checkout page has accessibility violations" (the latter requires `label`, `select-name` or `label-content-name-mismatch`).
- "all planted data-hh-id elements exist in the DOM": checks home-page `hhId`s outside the `noExplicitElement` set, then opens the cart and checks `cart-close-btn`.
- "planted-bugs.json covers all expected axe rule types": a plain assertion on the JSON.

There are no unit tests for the store components themselves.

## Deviations from the brief

- **Carousel not built.** The brief asked for an autoplaying low-contrast carousel. No carousel component, autoplay or animation exists in `components/` or `pages/`. `planted-bugs.json` still lists `bug-36` (`carousel-contrast`), and no element carries that `data-hh-id`.
- **Banner is not fixed.** The brief asked for a small fixed banner. It is a static block at the top of the page, with `role="banner"`.
- **E2E does not assert every rule in the JSON.** The brief asked for every `axeRule` in `planted-bugs.json` to appear. The test requires seven rules on the home page and treats `label` and `target-size` loosely (`label` is checked on checkout, with `select-name` accepted; `target-size` is not asserted from axe output).
- **"click here" link.** `bug-32` is filed under `link-name`, but the link has visible text, so axe does not flag it. It is a wording bug that only a person would catch.
- **Product page route.** The product page is the example `black-amber-pillar-candle`; the brief's cart "drawer" is a component opened from the header, not a route.
