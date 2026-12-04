---
inclusion: fileMatch
fileMatchPattern: ["packages/core/src/ai/**", "packages/core/src/fixers/ai-*.ts", "apps/extension/src/offscreen/**", "apps/web/server/**", "scripts/build-api.ts"]
---

# AI layer: free, tiered, honest

The AI is used for exactly two tasks:
1. `describeImage(image, context)` → alt text (or `""` if decorative)
2. `nameElement(elementSnapshot, context)` → an accessible name for an unlabeled button/link/control

## Tier order (first success wins)
0. **Cache**: keyed by `sha256(imageBytes)` or `sha256(normalisedOuterHTML + context)`. The extension stores in `chrome.storage.local`, the web app in IndexedDB, with an in-memory fallback.
1. **Prebaked**: `apps/web/public/prebaked/haunted-hollow.json`, keyed by a stable `data-hh-id` attribute on Haunted Hollow elements. This guarantees the judges' demo works with zero AI.
2. **On-device**: Chrome built-in Prompt API (`LanguageModel`, Gemini Nano).
   - Check `await LanguageModel.availability()` → `'available' | 'downloadable' | 'downloading' | 'unavailable'`. Only use it when `'available'`. Offer a "Download on-device AI" button for `'downloadable'` and show progress via the `monitor` option.
   - Create: `LanguageModel.create({ expectedInputs: [{ type: 'image' }], expectedOutputs: [{ type: 'text', languages: ['en'] }] })`.
   - In the extension, run it in an extension page (offscreen document or side panel), NOT the content script. First verify which contexts expose `LanguageModel` and write the finding into `docs/ARCHITECTURE.md`.
   - Reuse one session per task type. Use `session.clone()` per request to avoid context build-up. Destroy it on idle.
3. **Cloud**: one Vercel function that proxies to **Groq** (free tier, OpenAI-compatible API at `https://api.groq.com/openai/v1/chat/completions`). No Cloudflare.
   - Source in `apps/web/server/` (`ai-handler.ts`, `groq.ts`, `entry.ts`). `pnpm build:api` bundles it with esbuild into one self-contained file, `apps/web/api/ai.js`, because Vercel can miss relative imports between function files. `apps/web/vercel.json` rewrites the three routes to it with `?route=`.
   - The key is the server environment variable `GROQ_API_KEY` (Vercel Project Settings, or `apps/web/.env.local` for `pnpm dev`, where a Vite middleware serves `/api/*` with the same handler). Never put it in the repo, the extension or the browser bundle.
   - Vision: `qwen/qwen3.8-27b` with `reasoning_effort: "none"` (no thinking tokens). Each image costs 2,048 input tokens, so the free per-minute token limit allows only a few images per minute.
   - Text (element names): `openai/gpt-oss-20b` with `include_reasoning: false`, `reasoning_effort: "low"`. A different model has its own rate-limit bucket.
   - Put all instructions in the user message (Groq recommends no system prompt for reasoning models).
   - `POST /api/describe-image` `{ imageBase64: string (JPEG ≤ 512px longest side), context: string ≤ 600 chars }` → `{ text, decorative: boolean, backend: 'groq' }`
   - `POST /api/name-element` `{ html: string ≤ 1500 chars, context: string ≤ 600 chars }` → `{ name, backend }`
   - `GET /api/health` → `{ ok, groq: boolean, cap }` (never the key).
   - CORS: same origin, localhost, `chrome-extension://*`, plus `ALLOWED_ORIGINS`. Body size limit 1 MB. Daily cap (`DAILY_CAP`, default 800) counted in memory per server instance; it is a soft guard, Groq's limits are the hard one. Beyond the cap, or when Groq fails (429, 5xx, timeout, missing key, generic answer), return 429 so the client falls to the heuristic tier.
   - The web app calls the same-origin endpoint `/api`. The extension calls the deployed URL, or Groq directly with a user-supplied key (bring your own key, stored in `chrome.storage.local`).
   - Privacy copy must say page content is sent to Groq.
   - Cloud is opt-in in the extension (setting), on by default in the web demo.
4. **Heuristic**: no AI.
   - Image: filename/`title`/`figcaption`/nearby heading → "Red running shoes". Tracking pixels and images ≤ 16px → decorative.
   - Element: `title`, `aria-describedby` text, `data-*` hints, icon class names (`icon-cart`, `fa-trash`, `material-icons` text, SVG `<title>`, `use[href*=cart]`), `href` path segments.
   - Always `needsReview: true`.

## Prompts (keep in `prompts.ts`, shared by on-device and cloud)
Alt text:
```
You write alt text for web accessibility.
Rules: one sentence, under 125 characters, no "image of"/"picture of", describe purpose and essential content.
If the image is purely decorative, answer exactly: DECORATIVE
If the image is inside a link or button, describe the destination or action instead.
Page context: {context}
```
Element name:
```
You name unlabeled interactive web elements for screen reader users.
Return ONLY the name, max 40 characters, no quotes.
Buttons: start with a verb ("Add to cart", "Open menu"). Links: name the destination.
Element HTML: {html}
Nearby text: {context}
```

## Post-processing (always, any tier)
- Trim, strip quotes, remove leading "image of"/"picture of"/"an image showing".
- Enforce length limits (truncate at a word boundary).
- Reject empty or generic outputs ("button", "image", "link", "click here") → fall through to the next tier.
- Attach `source` and `needsReview` (`true` for heuristic and cloud, `false` only for rule fixes). On-device output is also `needsReview: true`, because AI output always needs human review.

## Image preparation
Fetch the image (extension service worker has host permissions; the web app uses same-origin), draw to `OffscreenCanvas`, downscale to ≤ 512px, export JPEG quality 0.8. Skip SVG data URIs > 200 KB and anything that fails CORS. Those go straight to the heuristic tier.
