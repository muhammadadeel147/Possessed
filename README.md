# POSSESSED

> "Your website is haunted by the barriers you built. Feel them. Then exorcise them."

A Kiroween 2026 hackathon project — Costume Contest category.

Possessed is an accessibility tool that lets developers *experience* the accessibility barriers on any web page, then fixes them live.

## Spirits

| Spirit | Simulates |
|---|---|
| 🌫️ The Fog | Low vision |
| 🩸 The Drain | Colour vision deficiency |
| 👁️ The Tunnel | Tunnel vision / glaucoma |
| 🔀 The Scramble | Dyslexia-like letter instability |
| 🤚 The Tremor | Motor tremor |
| 🕳️ The Void | Blindness / screen reader experience |

## Development

```bash
pnpm install
pnpm dev          # web app
pnpm dev:ext      # Chrome extension (watch)
pnpm test         # unit + property tests
pnpm test:e2e     # Playwright e2e
pnpm build        # production build
```

## Free AI tiers

Alt text and button names come from the first tier that gives a usable answer:

1. **Cache** (IndexedDB in the web app, `chrome.storage.local` in the extension)
2. **Prebaked** answers for the Haunted Hollow demo, so the judges' demo needs no AI at all
3. **On-device** Gemini Nano through Chrome's Prompt API, when your device supports it
4. **Cloud**: the `exorcist-ai` Cloudflare Worker, which calls Groq and falls back to Workers AI
5. **Heuristics** from filenames, icon class names and nearby text

Every AI or heuristic fix is marked "needs review". Cloud is opt-in in the extension. When it is on, page snippets and downscaled images are sent to Groq and, as a fallback, to Cloudflare Workers AI.

## Deploying the cloud AI Worker

You need a free Cloudflare account and a free Groq API key. The Groq key is stored only as a Worker secret. It never goes in the repo, the web app or the extension.

```bash
cd workers/exorcist-ai
npx wrangler login

# 1. Create the KV namespace for the daily call cap, then paste the printed id
#    into wrangler.toml under [[kv_namespaces]].
npx wrangler kv namespace create RATE_LIMIT

# 2. Store your Groq key as a secret (you paste it at the prompt).
npx wrangler secret put GROQ_API_KEY

# 3. Deploy and check it.
npx wrangler deploy
curl https://exorcist-ai.<your-subdomain>.workers.dev/health
# → {"ok":true,"backends":{"groq":true,"workersAi":true},"cap":800}
```

**Meta licence for the fallback vision model.** Workers AI requires a one-time `"agree"` request before `@cf/meta/llama-3.2-11b-vision-instruct` can be used. The Worker sends it automatically the first time it gets the licence error, then retries. To do it by hand instead:

```bash
curl https://api.cloudflare.com/client/v4/accounts/$CLOUDFLARE_ACCOUNT_ID/ai/run/@cf/meta/llama-3.2-11b-vision-instruct \
  -X POST -H "Authorization: Bearer $CLOUDFLARE_AUTH_TOKEN" -d '{ "prompt": "agree" }'
```

**Local development.** Copy `workers/exorcist-ai/.dev.vars.example` to `.dev.vars` (git-ignored), add your key, and run `pnpm worker:dev`.

**Limits.** Groq's free tier allows only a few images per minute (each image costs 2,048 input tokens). The Worker falls back to Workers AI when Groq returns 429. When both are exhausted, or after `DAILY_CAP` calls per UTC day, it returns 429 and the client uses its heuristics.

**Regenerating prebaked answers.** With the dev server running: `WORKER_URL=https://exorcist-ai.<you>.workers.dev pnpm prebake`. This writes a draft to `apps/web/public/prebaked/haunted-hollow.generated.json` and prints a review table. Copy only the entries you approve into `haunted-hollow.json`.

## License

MIT © 2026
