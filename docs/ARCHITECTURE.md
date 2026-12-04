# Architecture

> Updated as each stage lands.

## Monorepo overview

```
possessed/
├── packages/core       Framework-agnostic engine (no React, no chrome.*)
├── apps/web            Vite + React web app (landing, Haunted Hollow, Séance)
│   ├── server/         Cloud AI handler source (Groq proxy) and its tests
│   └── api/ai.js       GENERATED Vercel function, bundled from server/
├── apps/extension      Chrome MV3 extension
└── scripts/            build-api.ts, generate-prebaked.ts
```

## Data flow

```
page DOM
  └─► packages/core
        ├─ spirits/        simulations inside one <possessed-root> shadow host
        ├─ audit/          axe-core → Possession Level → spirit intensities
        ├─ fixers/         rule fixers + AI fixers (alt text, accessible names)
        └─ ai/TieredAi     cache → prebaked → on-device → cloud → heuristic
                                                        │
                                                        ▼
                                   /api (one Vercel function, apps/web/api/ai.js)
                                     POST /api/describe-image → Groq qwen/qwen3.8-27b
                                     POST /api/name-element   → Groq openai/gpt-oss-20b
                                     GET  /api/health
```

## AI layer decisions

- **Providers never read the DOM.** `fixers/ai-context.ts` turns an element into a plain `ImageRequest` or `ElementRequest`, so every provider can be tested with fakes.
- **One set of rules.** `ai/prompts.ts` holds both prompts and `postProcess`. The server handler imports the same file, so the browser and cloud tiers can't drift apart.
- **Images load lazily.** `ImageRequest.getImage()` fetches and downscales the image only when a tier actually needs pixels (on-device or cloud). Prebaked and cached answers never download the image.
- **Cache key.** sha256 of the image URL, `data-hh-id` and context (not of the image bytes, because hashing bytes would force a download before the cache could hit). Heuristic answers are not cached, so a later run can reach a better tier.
- **Vercel instead of Cloudflare.** The cloud tier started as a Cloudflare Worker with a Workers AI fallback. It moved to a Vercel function so setup needs no CLI: import the repo, set `GROQ_API_KEY`, deploy. The trade-off is losing the Workers AI fallback, so when Groq is rate-limited the client uses its heuristics.
- **One bundled function file.** Vercel can leave relative imports between function files out of the deployed bundle (the build passes, the endpoints fail at runtime). `pnpm build:api` bundles `apps/web/server/entry.ts` with esbuild into `apps/web/api/ai.js`, which has no imports. `vercel.json` rewrites the three routes to it with `?route=`, following Vercel's advice to use one function that routes by path. A test fails if the committed bundle is stale, and another imports it and calls it.
- **Same handler in dev.** A Vite middleware (`apps/web/vite.config.ts`) serves `/api/*` in `pnpm dev` with the same handler, reading `GROQ_API_KEY` from `apps/web/.env.local` on the server side only.
- **Daily cap.** Counted in memory per server instance and reset on restart. It is a soft guard; Groq's own rate limits are the hard one.

## Exorcism decisions

- **The orchestrator has no DOM effects of its own.** Scrolling and the cleansing wisp go through `CleansingPort`, and banishing through `onBanish`, so `exorcism/orchestrator.ts` is tested with fake fixers and a fake audit. `createPossession().ritual()` wires the real ones.
- **Full re-audit per batch.** After every 5 fixes the whole page is re-audited rather than only the fixed elements, because the Possession Level needs page-wide counts. Haunted Hollow audits in about 200 ms; Stage 11 measures large pages.
- **Spirits only weaken.** An active spirit's new intensity is `current × (violations now / at start)`, so a user's manual setting is respected and never raised. At zero it fades out and a toast says it was banished.
- **Images before links.** An image's new alt text names the link around it, so that link needs no fix of its own; the Grimoire lists it under "Also cleansed" with the reason.
- **Report-only rules are not tasks.** Heading order and landmarks need a human; they appear in the Grimoire under "Spirits that need a human exorcist".

## Extension architecture (Stage 9)

```
side panel (React SeanceConsole, ExtensionBackend)
   │  long-lived port "possessed-seance", RpcEndpoint (requests, responses, events)
   ▼
content script (content.js, IIFE) ── createPossession(document) from packages/core
   │  chrome.runtime messages
   ▼
service worker (service-worker.js) ── injection, shortcuts, cloud and image fetches
```

- **One console, two backends.** The console UI and `SeanceController` live in `packages/console`. The extension reaches the page through `ExtensionBackend` (port RPC). The web `/seance` demo will use `LocalBackend` on the same document.
- **On-device AI runs in the side panel.** Chrome's docs say the Prompt API (`LanguageModel`) is available to extensions from Chrome 138, and that a model download needs a user gesture in a visible page. The side panel is visible and receives the gesture, so it hosts the model, and the content script asks it through the port (`PanelOnDeviceProvider`). There is no offscreen document and no `offscreen` permission. This follows the docs and has not yet been verified on a device with Gemini Nano.
- **Cross-origin fetches go through the service worker.** Cloud requests and image pixels for AI are fetched by the worker, so the page's CSP and CORS rules don't block them. Image access needs the optional `<all_urls>` host permission, requested from Settings.
- **Three builds.** `apps/extension/scripts/build.ts` builds `content.js` (IIFE, because content scripts can't be modules), `service-worker.js` (ESM) and the side panel page. `--e2e` writes `dist-e2e` with localhost host permissions so Playwright can drive it.
- **Small worker.** The worker imports only `@possessed/console/types`, and `packages/core` is marked `sideEffects: false`, which keeps the worker near 4 KB.

## Web app architecture (Stage 10)

- **The controller runs inside the store's iframe.** `/seance` shows Haunted Hollow in a same-origin iframe next to the shared `SeanceConsole`. axe-core audits the window it was loaded in (`axe.run` with no element context scans its own `document`), so a controller in the parent page would audit the console instead of the store. Haunted Hollow therefore loads `seance/guest.ts` when it finds the parent's host object, creates the `SeanceController` on its own document, and hands it to the parent (`seance/bridge.ts`). Same-origin frames can share objects directly, so there is no message passing. `IframeBackend` implements `ConsoleBackend` around that controller. The standalone store never loads this code.
- **Shared console as a package.** Stage 9 put the console UI in `packages/console` (rather than an `apps/web/src/console` path alias), so the extension and the web demo import the same components.
- **Web AI tiers.** Prebaked answers first, then on-device when the browser exposes `LanguageModel`, then the cloud function at the same origin's `/api`. Cloud AI is on by default here (the demo store has no private content) and can be turned off in Settings.
- **Code splitting.** Only the landing page is in the entry chunk (about 64 KB gzipped). The Séance, the store, the Grimoire and axe-core (about 215 KB gzipped) load on demand.
- **Bookmarklet.** `bookmarklet/main.ts` is bundled by esbuild (from a Vite plugin) into one IIFE in `public/bookmarklet.js`: spirits, audit and the meter in a panel inside the `<possessed-root>` shadow host. It includes axe-core, so it is about 750 KB.
- **Generated assets.** `/grimoire/demo` reads `public/grimoire/demo.json`, recorded from a real exorcism by `pnpm demo:grimoire`. `public/og.png` is rendered locally by `pnpm og` and committed, because Vercel's build image lacks the fonts.
