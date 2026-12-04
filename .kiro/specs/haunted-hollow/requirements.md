# Requirements Document

> Written retrospectively on 2026-12-04 from the Stage 1 brief in the master prompt and the code that shipped. The build itself ran from the stage brief and the steering files, not from this document.

## Introduction

Haunted Hollow is a demo store ("Curiosities & Candles") inside `apps/web`, served under `/haunted-hollow`. It looks like a polished boutique and is built to fail accessibility checks on purpose. It is the test bed for every later stage: the spirits, the audit, the fixers and the Grimoire all run against it. It is the only place in the repository where inaccessible markup is allowed.

Each planted bug is recorded in `apps/web/src/haunted-hollow/planted-bugs.json` (37 entries). A Playwright test runs axe-core against the store to show the problems are real.

## Requirements

### Requirement 1: A store that looks professional

**User Story:** As a judge or developer watching a demo, I want the store to look like a finished product, so that the gap between how it looks and how it works is obvious.

#### Acceptance Criteria

1. WHEN a user opens `/haunted-hollow` THEN the system SHALL render a home page with a hero section, a featured-products grid and a newsletter form.
2. WHEN a user opens `/haunted-hollow/p/:slug` for a known product slug THEN the system SHALL render that product's detail page.
3. WHEN a user opens `/haunted-hollow/checkout` THEN the system SHALL render a checkout form.
4. WHEN a user activates the cart button in the header THEN the system SHALL open a cart drawer.
5. The system SHALL style the store with its own palette in `haunted-hollow.css`, separate from Possessed's own UI styles.
6. The system SHALL load product images from local SVG files under `public/haunted-hollow/images/` that have camera-style filenames (for example `IMG_4821.jpg.svg`).

### Requirement 2: Planted accessibility violations

**User Story:** As a developer testing Possessed, I want a known set of accessibility bugs, so that I can check that every audit and fix finds or repairs them.

#### Acceptance Criteria

1. The system SHALL plant at least 35 accessibility violations across the home, product and checkout pages.
2. The system SHALL cover these axe rule ids: `image-alt`, `button-name`, `link-name`, `color-contrast`, `label`, `target-size`, `html-has-lang`, `heading-order` and `region`.
3. WHEN the hero image renders THEN it SHALL have no `alt` attribute and a meaningless camera filename.
4. WHEN icon-only controls render (cart, search, wishlist, close, quantity) THEN they SHALL contain inline SVG with no accessible name.
5. WHEN the home page renders THEN it SHALL include a `div` styled as a button that has an `onClick` handler, no role and no `tabindex`.
6. WHEN the home page renders THEN its headings SHALL jump from `h1` to `h4`, and its main content SHALL sit outside a `main` landmark.
7. IF a fix is applied to any planted bug THEN that fix SHALL come from Possessed at runtime, never from the store's own source.

### Requirement 3: Language attribute removed only while mounted

**User Story:** As a developer, I want the missing `lang` attribute to exist only on Haunted Hollow routes, so that the rest of the web app stays valid.

#### Acceptance Criteria

1. WHEN the `HauntedHollow` component mounts THEN the system SHALL remove the `lang` attribute from `<html>`.
2. WHEN the component unmounts THEN the system SHALL restore the `lang` value that was present before mount.
3. IF `<html>` had no `lang` before mount THEN the system SHALL leave it without one after unmount.

### Requirement 4: Planted-bug catalogue and stable identifiers

**User Story:** As a test author, I want a machine-readable list of every planted bug, so that tests and fixers can look bugs up by id.

#### Acceptance Criteria

1. The system SHALL provide `planted-bugs.json` as an array of `{ id, hhId, axeRule, page, description, expectedFix }` objects.
2. The file SHALL list 37 bugs: 28 on `home`, 5 on `product` and 4 on `checkout`.
3. WHEN a planted bug is attached to a single element THEN that element SHALL carry `data-hh-id` equal to the entry's `hhId`.
4. IF a bug is applied through a CSS class, a document-level attribute or page structure THEN its `hhId` MAY have no matching `data-hh-id` element.
5. The `page` value of each entry SHALL be one of `home`, `product` or `checkout`.

### Requirement 5: Accessible demo banner

**User Story:** As a visitor, I want a clear notice that the store is broken on purpose, so that I do not mistake it for a real shop.

#### Acceptance Criteria

1. WHEN any Haunted Hollow page renders THEN the system SHALL show the text "Haunted Hollow is intentionally inaccessible. It's a demo for Possessed." at the top of the page.
2. The banner SHALL use light text (`#ece6d9`) on a dark background (`#1a1209`) and SHALL include a link to `/` with the text "Possessed".
3. The banner SHALL NOT be listed in `planted-bugs.json` and SHALL be written without any planted bug. No test checks the banner on its own.

### Requirement 6: End-to-end proof that the haunting is real

**User Story:** As a maintainer, I want an automated check against a real browser, so that I know the planted bugs are detectable by axe-core.

#### Acceptance Criteria

1. WHEN `tests/e2e/haunted-hollow.test.ts` loads the home page and runs axe-core with the `wcag2a`, `wcag2aa`, `wcag21a` and `wcag21aa` tags THEN it SHALL assert at least 35 violation nodes in total.
2. WHEN the same test runs axe-core with `best-practice` added THEN it SHALL assert that `image-alt`, `button-name`, `link-name`, `color-contrast`, `html-has-lang`, `heading-order` and `region` are all reported.
3. WHEN the checkout page is audited THEN the test SHALL assert a `label`, `select-name` or `label-content-name-mismatch` violation.
4. WHEN the product page is audited THEN the test SHALL assert more than zero violation nodes.
5. WHEN the home page is loaded THEN the test SHALL assert that each home-page `hhId` that has its own element is attached to the DOM, and that `cart-close-btn` is attached after the cart opens.
6. The test SHALL assert that the rule ids in `planted-bugs.json` include the nine rules named in Requirement 2.2.
