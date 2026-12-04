# Implementation Plan

- [x] 1. Scaffold the store routes and layout
  - `apps/web/src/haunted-hollow/HauntedHollow.tsx` with `<Routes>` for `/`, `/p/:slug`, `/checkout`
  - Lazy-load the route in `apps/web/src/App.tsx` under `/haunted-hollow/*`
  - _Requirements: 1.1, 1.2, 1.3_

- [x] 2. Add product data and local illustrations
  - `products.ts` with slugs, prices and descriptions
  - Seven SVG illustrations in `apps/web/public/haunted-hollow/images/` with camera-style filenames
  - _Requirements: 1.6_

- [x] 3. Style the store
  - `haunted-hollow.css` with a moody boutique palette, separate from Possessed's tokens
  - _Requirements: 1.5_

- [x] 4. Build header, footer and cart drawer
  - `components/HHHeader.tsx`, `HHFooter.tsx`, `HHCartDrawer.tsx`
  - Cart button opens the drawer; the drawer's close button is a planted bug (`cart-close-btn`)
  - _Requirements: 1.4, 2.4_

- [x] 5. Build home, product and checkout pages with planted bugs
  - `pages/HHHome.tsx`, `HHProduct.tsx`, `HHCheckout.tsx`
  - Missing alt text, icon-only buttons, empty links, low-contrast text, unlabelled inputs and select, tiny quantity buttons, h1 to h4 jump, no `main`, div-as-button
  - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5, 2.6_

- [x] 6. Remove `lang` only while mounted
  - Effect in `HauntedHollow.tsx` that stores, removes and restores `lang`
  - _Requirements: 3.1, 3.2, 3.3_

- [x] 7. Write `planted-bugs.json`
  - 37 entries (28 home, 5 product, 4 checkout) with `data-hh-id` on single-element bugs
  - _Requirements: 2.1, 2.2, 4.1, 4.2, 4.3, 4.4, 4.5_

- [x] 8. Add the accessible demo banner
  - Static `role="banner"` block with the "intentionally inaccessible" text and a link to `/`
  - _Requirements: 5.1, 5.2, 5.3_

- [x] 9. Write the Playwright axe test
  - `tests/e2e/haunted-hollow.test.ts`: 35-node threshold on home, seven home rules, product and checkout checks, `data-hh-id` presence, JSON rule coverage
  - _Requirements: 6.1, 6.2, 6.3, 6.4, 6.5, 6.6_

- [ ] 10. Autoplaying low-contrast carousel (not done)
  - `bug-36` is in `planted-bugs.json` but no carousel, autoplay or `carousel-contrast` element exists
  - _Requirements: 2.1_

- [ ] 11. Fixed-position banner (not done)
  - The banner is a static block at the top of the page, not fixed
  - _Requirements: 5.1_

- [ ] 12. Assert every `axeRule` from `planted-bugs.json` in e2e (not done)
  - Today the test requires seven home rules and a loose label check; `target-size` is not asserted from axe output
  - _Requirements: 6.2, 6.6_
