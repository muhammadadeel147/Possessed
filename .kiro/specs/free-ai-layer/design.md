# Design Document

## Overview

The AI layer answers two questions: "what alt text does this image need?" and "what accessible name does this control need?". Providers never touch the DOM. Fixers turn elements into plain request objects (`ImageRequest`, `ElementRequest`), hand them to `TieredAi`, and apply the answer as an attribute. This keeps providers easy to fake in tests and keeps `packages/core` free of `chrome.*` and React.

## Architecture

```
fixers/ai-fixers.ts ── buildImageRequest / buildElementRequest (fixers/ai-context.ts)
        │
        ▼
ai/describe.ts  TieredAi
  cache ─► prebaked ─► confident heuristic ─► on-device ─► cloud ─► heuristic
                                                              │
                                      apps/web/api/ai.js (Vercel function)
                                        = bundle of apps/web/server/*  ─► Groq
```

- The confident heuristic runs once, just before the first non-prebaked tier. Reviewed prebaked answers still win over it.
- `postProcess` (in `ai/prompts.ts`) cleans every answer. The same file is bundled into the Vercel function, so there is one source of truth.
- The web app calls `/api` on its own origin. The extension builds a `KeyValueCache` over `chrome.storage.local` and a `CloudProvider` pointed at the deployed URL. The on-device provider runs in the side panel, and the content script reaches it through `PanelOnDeviceProvider`.
- Images are fetched lazily. `ImageRequest.getImage()` is memoised, so cached and prebaked answers never download pixels.

## Components and Interfaces

`packages/core/src/ai/types.ts`
- `type AiSource = 'prebaked' | 'on-device' | 'cloud' | 'heuristic'`
- `interface AiProvider { readonly id: AiSource; available(): Promise<boolean>; describeImage(req: ImageRequest): Promise<AiAnswer | null>; nameElement(req: ElementRequest): Promise<AiAnswer | null> }`
- `interface AiAnswer { text: string; decorative?: boolean; source: AiSource }`
- `interface PreparedImage { blob; base64; hash; width; height }`

`ai/describe.ts`
- `class TieredAi { constructor(options: TieredAiOptions); setDisabled(source, disabled): void; describeImage(req): Promise<TieredAnswer>; nameElement(req): Promise<TieredAnswer> }`
- `TieredAnswer { text; decorative; source; cached }`. The cache key is `sha256(src + hhId + context)` for images and `sha256(normalised html + hhId + context)` for elements.

`ai/prompts.ts`: `postProcess(raw, kind: 'alt' | 'name'): PostProcessed | null`, `altTextPrompt`, `nameElementPrompt`, `isGeneric`, `ALT_MAX = 125`, `NAME_MAX = 40`, `GENERIC_WORDS`.

`ai/cache.ts`: `CachePort { get; set }`, `MemoryCache`, `KeyValueCache(store, prefix)`, `IndexedDbCache`, `createWebCache()`. IndexedDB errors are swallowed so a failed cache write never breaks a fix.

`ai/image-prep.ts`: `prepareImage(src, { fetch, maxSide = 512, maxBytes = 8 MB }): Promise<PreparedImage | null>`; `ai/hash.ts`: `sha256Hex`.

`ai/providers/`
- `PrebakedProvider.fromUrl | fromMap`
- `OnDeviceProvider({ api, timeoutMs = 20000, idleMs = 60000 })` with `availability(task)`, `downloadModel(onProgress)`, `destroy()`
- `CloudProvider({ endpoint, fetch, timeoutMs = 15000, now })` with `exhausted`
- `HeuristicProvider` with `confidentImage`, `confidentName`, plus `humaniseFilename`, `nameFromTokens`, `isDecorativeBySize`

`fixers/ai-fixers.ts`: `createImageAltFixer(options: AiFixerOptions): Fixer` and `createAccessibleNameFixer(options): Fixer`, where `AiFixerOptions { ai: TieredAi; prepare?: (src) => Promise<PreparedImage | null> }`.

`apps/web/server/`
- `ai-handler.ts`: `handle(request, env: ApiEnv, quota: QuotaPort, now?): Promise<Response>`, `MemoryQuota(cap)`, `capOf(env)`, `json(...)`
- `groq.ts`: `describeImage`, `nameElement`, `BackendUnavailable`, model constants `GROQ_VISION`, `GROQ_TEXT`
- `entry.ts`: default export `{ fetch }`, turning crashes into a 500
- Routes are resolved from `?route=` (after the `vercel.json` rewrites) or from the path (local dev).

## Data Models

- Prebaked file: `{ _meta, "<hhId>" | "<hhId>|<filename>": { kind: 'image' | 'name', text, decorative? } }`. It holds 30 reviewed entries for Haunted Hollow.
- Cloud request bodies: `{ imageBase64, context }` and `{ html, context }`. Responses: `{ text, decorative, backend }`, `{ name, backend }`, `{ ok, groq, cap }`.
- `FixResult` (fixers/types.ts) carries `source: FixSource`, `needsReview: true` for every AI and heuristic fix, `before`, `after` and `undo`.

## Error Handling

- Provider errors are caught in `TieredAi.resolve` and treated as "no answer".
- The server maps any Groq failure (no key, non-2xx, timeout, unusable text) to 429. Groq's error text is logged server-side and never returned.
- `prepareImage` returns null instead of throwing, so the fixer falls to a tier that needs no pixels.
- On-device `run()` returns null on timeout or error and always destroys its clone.
- The daily cap is held in memory per server instance and resets on restart. It is a soft guard. Groq's own limits are the hard one.

## Testing Strategy

- `ai/prompts.prop.test.ts`: property "result is null or satisfies every rule" over 2,000 runs (length limit, never empty, no "image of"/"picture of" prefix, never a generic word), plus examples for think blocks, decorative, truncation and the prompt text.
- `ai/describe.prop.test.ts`: property "always returns a usable answer when other tiers fail randomly" (400 runs), and ordering tests for confident hints, prebaked precedence, generic fall-through, cloud opt-out and caching.
- `ai/providers/providers.test.ts`: fakes for prebaked, on-device (missing API, unavailable states, clone reuse, image blob, timeout), cloud (mapping, 429 exhaustion, network errors), heuristic, `prepareImage` failures and `KeyValueCache`.
- `fixers/ai-fixers.test.ts`: image and name fixers, context builders, and a property-style loop that apply then undo restores `outerHTML` for every fixture.
- `apps/web/server/ai-handler.test.ts`: routing, CORS, validation, Groq request shape and the daily cap. `api-bundle.test.ts`: stale-bundle check, no imports, no `gsk_` secrets, and the generated file answering the rewritten routes.
- `tests/e2e/ai-fixers.test.ts`: prebaked fixes offline, per-product alt on product pages, and heuristic-only naming.
- Not covered by a test: the `downloadModel` progress path with a real `monitor`, the 60 s idle destroy, the 15 s cloud timeout, and `IndexedDbCache`.
- Live check, not automated: all 30 Haunted Hollow elements through real Groq found three wrong answers (a 3px divider described as a candle product card, a heart icon named "Add to Basket", the header cart icon named "Add to cart"). The fix was the confident-heuristic step. A live browser run also found five product images given the heading "Featured Collection" as alt text; `ai-context.ts` now walks up to the nearest ancestor with its own text. Regression tests cover both.

## Deviations from the brief

- **Cloudflare Worker replaced by a Vercel function.** The brief asked for `workers/exorcist-ai` with Workers AI, a KV daily cap and `wrangler deploy`. The build moved to one Vercel function (source in `apps/web/server/`, bundled to `apps/web/api/ai.js`) calling Groq, so setup needs no CLI. There is no Workers AI fallback, no KV counter and no Miniflare test; the cap is in memory and the tests call the handler directly.
- **Routes** are `/api/describe-image`, `/api/name-element` and `/api/health`, rewritten by `apps/web/vercel.json`, rather than Worker paths.
- **Tier order** gained a confident-heuristic step before the AI tiers, which the brief did not have.
- **Provider signatures** take request objects (`ImageRequest`, `ElementRequest`) instead of `(img, context)` and `(html, context)`.
- **Cache keys** hash the source URL, `data-hh-id` and context rather than image bytes, so a cache hit never downloads the image. `PreparedImage.hash` is computed but not used for the key.
- **Prebaked drafts** go to git-ignored `scripts/output/`, not `public/`, and are copied by hand after review. The script prints the review table the brief asked for.
