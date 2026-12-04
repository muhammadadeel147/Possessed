# Requirements Document

> Written retrospectively on 2026-12-04 from the Stage 7 brief in the master prompt and the code that shipped. The build itself ran from the stage brief and the steering files, not from this document.

## Introduction

Possessed repairs two kinds of accessibility barrier with AI help: images with no alt text, and buttons, links and controls with no accessible name. This spec covers the free AI layer that writes those texts, and the fixers that apply them. The whole layer costs $0 to run. Answers come from a chain of tiers: cache, prebaked answers, a confident heuristic, on-device AI (Chrome Prompt API), cloud AI (a Vercel function that proxies the Groq free tier), and a last heuristic that always answers. Every answer is cleaned by one shared `postProcess` function. Every AI or heuristic fix is flagged for human review.

The code lives in `packages/core/src/ai/`, `packages/core/src/fixers/ai-fixers.ts` and `ai-context.ts`, `apps/web/server/`, `apps/web/api/ai.js`, `scripts/build-api.ts` and `scripts/generate-prebaked.ts`.

## Requirements

### Requirement 1: Tiered answers that always resolve

**User Story:** As a developer exorcising a page, I want every unlabeled image and control to get a usable text, so that an AI outage never leaves a barrier unaddressed.

#### Acceptance Criteria

1. WHEN `TieredAi.describeImage` or `TieredAi.nameElement` is called THEN the system SHALL try, in order, the cache, the prebaked provider, a confident heuristic, the remaining enabled providers (on-device, then cloud), and finally the heuristic provider, and return the first answer that survives `postProcess`.
2. WHEN a provider throws, returns null, or returns an empty or generic answer THEN the system SHALL fall through to the next tier and SHALL NOT propagate the error.
3. WHEN every other tier fails THEN the system SHALL still return a `TieredAnswer`, using the heuristic text or a fixed fallback ("Unlabelled image", "Unlabelled button", "Unlabelled link", "Unlabelled field").
4. WHEN a non-heuristic tier answers THEN the system SHALL store the answer in the `CachePort` under a sha256 key of the request, and WHEN the same request repeats THEN the system SHALL return the cached text with its original source and `cached: true`.
5. WHEN the heuristic tier answers THEN the system SHALL NOT cache the answer, so that a later run can reach a better tier.
6. IF a tier id is passed in `disabled` or `setDisabled(source, true)` is called THEN the system SHALL skip that tier. The heuristic tier SHALL NOT be disableable.
7. WHEN a result is returned THEN the system SHALL report which tier answered (`prebaked`, `on-device`, `cloud` or `heuristic`).

### Requirement 2: Confident heuristics answer before any AI tier

**User Story:** As a developer, I want clear hints on the page to win over a model's guess, so that icon buttons and dividers are not mislabelled.

#### Acceptance Criteria

1. WHEN an image is 16px or smaller in both directions, 4px or thinner in either direction, or its URL contains `pixel`, `beacon`, `tracking` or `spacer` THEN the system SHALL mark it decorative and SHALL NOT call an on-device or cloud tier.
2. WHEN an element has a `title`, an `aria-describedby` text, a symbol text (such as `+`, `×`, `‹`), an icon-dictionary match in its icon, class or `data-*` hints, or a known social or mailto/tel link host THEN the system SHALL use that name before any on-device or cloud tier.
3. WHEN a prebaked answer exists for the element THEN the system SHALL use it in preference to the confident heuristic.
4. WHEN no confident answer exists THEN the heuristic provider SHALL derive an image alt from `title`, `figcaption`, a humanised filename (`red_running-shoes_02.jpg` becomes "Red running shoes"), nearby text or the nearest heading, and SHALL reject camera names such as `IMG_4821`.
5. WHEN a link or button has only an href to a known path THEN the heuristic SHALL name it from the host or the last path segment.

### Requirement 3: Shared prompts and post-processing

**User Story:** As a maintainer, I want one set of prompts and cleaning rules used by every tier, so that on-device, cloud and heuristic answers follow the same standard.

#### Acceptance Criteria

1. WHEN any tier returns text THEN `postProcess(raw, kind)` SHALL remove `<think>` blocks, keep only the first non-empty line, strip labels, quotes and "image of" style prefixes, and collapse whitespace.
2. WHEN `kind` is `alt` THEN the output SHALL be at most 125 characters. WHEN `kind` is `name` THEN it SHALL be at most 40 characters and have trailing periods removed. Truncation SHALL occur at a word boundary.
3. IF the cleaned text is empty, or equals a generic word from `GENERIC_WORDS` (such as "button", "image", "click here") THEN `postProcess` SHALL return null.
4. WHEN the model answers `DECORATIVE` THEN `postProcess` SHALL return `{ text: '', decorative: true }` for alt text and null for names.
5. WHEN `postProcess` returns text THEN the text SHALL never start with "image of" or "picture of" in any letter case.
6. The prompts `altTextPrompt` and `nameElementPrompt` SHALL cap the context at 600 characters and the element HTML at 1,500 characters.

### Requirement 4: On-device AI through the Prompt API

**User Story:** As a privacy-minded user, I want page content to stay in my browser whenever Chrome can write the text itself, so that nothing is sent to a server unless needed.

#### Acceptance Criteria

1. WHEN `LanguageModel` is undefined or its `availability()` throws THEN `OnDeviceProvider` SHALL report `unavailable` and SHALL NOT throw.
2. WHEN availability is anything other than `available` THEN `describeImage` and `nameElement` SHALL return null.
3. WHEN availability is `downloadable` THEN `downloadModel(onProgress)` SHALL create a session with a `monitor` and report progress as a fraction, and resolve false when the model cannot be created.
4. WHEN a request runs THEN the provider SHALL reuse one base session per task type (image, name), call `clone()` per request, and destroy the clone afterwards.
5. IF a request takes longer than 20 seconds THEN the provider SHALL abort it and return null.
6. WHEN the provider is idle for 60 seconds THEN it SHALL destroy its base sessions.

### Requirement 5: Cloud AI through one Vercel function

**User Story:** As a user without a capable browser, I want a free cloud fallback, so that I still get good alt text and names.

#### Acceptance Criteria

1. WHEN `POST /api/describe-image` receives a base64 JPEG and a context THEN the function SHALL call Groq `qwen/qwen3.8-27b` and return `{ text, decorative, backend: 'groq' }`. WHEN `POST /api/name-element` receives HTML and a context THEN it SHALL call `openai/gpt-oss-20b` and return `{ name, backend }`. WHEN `GET /api/health` is called THEN it SHALL return `{ ok, groq, cap }` and never the key.
2. IF the body exceeds 1 MB, the context exceeds 600 characters, the HTML exceeds 1,500 characters, the image is not base64, or the JSON is invalid THEN the function SHALL answer 413 or 400 without calling Groq or counting the call.
3. WHEN the daily cap (`DAILY_CAP`, default 800 per server instance, per UTC day) is reached, Groq has no key, fails, times out after 12 seconds, or gives an answer that `postProcess` rejects THEN the function SHALL answer 429 so the client falls through.
4. WHEN a browser request comes from the same origin, localhost, a `chrome-extension://` origin or `ALLOWED_ORIGINS` THEN the function SHALL allow it. WHEN it comes from another origin THEN it SHALL answer 403. Calls with no Origin header SHALL be allowed.
5. WHEN `CloudProvider` receives a 429 THEN it SHALL treat the provider as exhausted for 10 minutes. It SHALL time out a request after 15 seconds and return null on network errors.
6. The `GROQ_API_KEY` value SHALL exist only as a server environment variable and SHALL NOT appear in the repository, the web bundle, the extension, or `apps/web/api/ai.js`.

### Requirement 6: A self-contained, tested function bundle

**User Story:** As a maintainer deploying on Vercel without a CLI, I want the function to run exactly as tested, so that a missing relative import cannot break production.

#### Acceptance Criteria

1. WHEN `pnpm build:api` runs THEN the system SHALL bundle `apps/web/server/entry.ts` and the shared prompts into `apps/web/api/ai.js` with no import or require statements.
2. IF the committed `apps/web/api/ai.js` differs from a fresh bundle THEN the test suite SHALL fail with a message to run `pnpm build:api`.
3. WHEN `pnpm dev` runs THEN a Vite middleware SHALL serve `/api/*` with the same handler, reading the key from `apps/web/.env.local` on the server side.

### Requirement 7: Prebaked answers for the demo

**User Story:** As a judge opening Haunted Hollow offline, I want good alt text and names with no AI or network, so that the demo always works.

#### Acceptance Criteria

1. WHEN an element carries a `data-hh-id` that is in `apps/web/public/prebaked/haunted-hollow.json` THEN `PrebakedProvider` SHALL answer with the reviewed text, using the key `<hhId>|<filename>` first for images reused across pages.
2. WHEN the JSON fails to load, or an entry is malformed, or the id has no entry or the wrong kind THEN the provider SHALL return null.
3. WHEN `pnpm prebake` runs THEN it SHALL write a draft to the git-ignored `scripts/output/` and print a review table, and SHALL NOT overwrite the reviewed `haunted-hollow.json`.

### Requirement 8: AI fixers that are honest and reversible

**User Story:** As a developer, I want AI fixes applied as plain attributes that I can review and undo, so that I stay in control.

#### Acceptance Criteria

1. WHEN the image fixer handles `image-alt`, `role-img-alt` or `input-image-alt` THEN it SHALL set `alt` on `img` and `input`, set `aria-label` on `role="img"` and SVG, or set `alt=""` (or `aria-hidden="true"` on non-`img`) for decorative images.
2. WHEN the name fixer handles `button-name`, `link-name`, `input-button-name`, `aria-command-name` or `aria-input-field-name` THEN it SHALL set `aria-label`, or `value` for input buttons.
3. WHEN either fixer returns a `FixResult` THEN it SHALL carry the answering tier as `source`, `needsReview: true`, and a note saying where the text came from.
4. WHEN a fix is undone THEN the element's `outerHTML` SHALL equal its value before the fix.
5. WHEN the fixer builds a request THEN it SHALL gather the nearest heading, `figcaption`, link or button context, page title, and surrounding text up to 600 characters, using the nearest ancestor that has its own text so a product image gets its product name, not the section heading.
6. WHEN an image must be sent to a model THEN `prepareImage` SHALL fetch it, downscale it to at most 512px as a JPEG, and return base64 and a sha256 hash, or null on fetch failure, an oversize file, or an SVG data URI over 200 KB.
