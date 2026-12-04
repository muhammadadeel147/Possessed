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

## Open question for Stage 9

Which extension contexts expose `LanguageModel` (offscreen document, side panel, service worker) on current Chrome Stable still has to be verified. The finding goes here.
