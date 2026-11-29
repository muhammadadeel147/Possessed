# Architecture

> Updated as each stage lands.

## Monorepo overview

```
possessed/
├── packages/core       Framework-agnostic engine (no React, no chrome.*)
├── apps/web            Vite + React web app (landing, Haunted Hollow, Séance)
├── apps/extension      Chrome MV3 extension
└── workers/exorcist-ai Cloudflare Worker (cloud AI proxy: Groq, then Workers AI)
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
                                      workers/exorcist-ai (POST /describe-image, /name-element)
                                        ├─ Groq: qwen/qwen3.8-27b (images), openai/gpt-oss-20b (names)
                                        └─ Workers AI fallback: llama-3.2-11b-vision, llama-3.1-8b
```

## AI layer decisions

- **Providers never read the DOM.** `fixers/ai-context.ts` turns an element into a plain `ImageRequest` or `ElementRequest`, so every provider can be tested with fakes.
- **One set of rules.** `ai/prompts.ts` holds both prompts and `postProcess`. The Worker imports the same file, so the browser and cloud tiers can't drift apart.
- **Images load lazily.** `ImageRequest.getImage()` fetches and downscales the image only when a tier actually needs pixels (on-device or cloud). Prebaked and cached answers never download the image.
- **Cache key.** sha256 of the image URL, `data-hh-id` and context (not of the image bytes, because hashing bytes would force a download before the cache could hit). Heuristic answers are not cached, so a later run can reach a better tier.
- **Groq first, Workers AI fallback.** Groq gives faster, newer vision models but its free per-minute token limit allows only a few images a minute. The Worker falls back to Workers AI on any Groq failure, and returns 429 when both fail so the client uses its heuristics.
- **Daily cap.** A KV counter keyed by UTC date. KV is eventually consistent, so the cap is approximate. That is acceptable for a free-tier guard.

## Open question for Stage 9

Which extension contexts expose `LanguageModel` (offscreen document, side panel, service worker) on current Chrome Stable still has to be verified. The finding goes here.
