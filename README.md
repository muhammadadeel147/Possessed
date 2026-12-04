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
pnpm dev          # web app (also serves /api locally)
pnpm dev:ext      # Chrome extension (watch)
pnpm test         # unit + property tests
pnpm test:e2e     # Playwright e2e
pnpm build        # production build
pnpm build:api    # rebundle the /api Vercel function after changing apps/web/server
```

## Free AI tiers

Alt text and button names come from the first tier that gives a usable answer:

1. **Cache** (IndexedDB in the web app, `chrome.storage.local` in the extension)
2. **Prebaked** answers for the Haunted Hollow demo, so the judges' demo needs no AI at all
3. **On-device** Gemini Nano through Chrome's Prompt API, when your device supports it
4. **Cloud**: a small Vercel function at `/api` that calls Groq's free tier
5. **Heuristics** from filenames, icon class names and nearby text

Every AI or heuristic fix is marked "needs review". Cloud is opt-in in the extension. When it is on, page snippets and downscaled images are sent to Groq.

## Setting up the cloud AI tier

The cloud tier is optional. Without it, Possessed uses the other four tiers, and the Haunted Hollow demo still works fully offline.

You need a free [Groq API key](https://console.groq.com/keys). The key is a server-side environment variable only. It never goes in the repo, the browser bundle or the extension.

**Local development**

1. Copy `apps/web/.env.example` to `apps/web/.env.local` (git-ignored) and put your key in it.
2. Run `pnpm dev`. Vite serves `/api/*` with the same handler Vercel runs.
3. Check it: open `http://localhost:5173/api/health`. You should see `"groq":true`.

**Deploying on Vercel (no CLI needed)**

1. On [vercel.com](https://vercel.com), choose **Add New → Project** and import this GitHub repo.
2. Set **Root Directory** to `apps/web`. Vercel detects Vite and pnpm.
3. Under **Environment Variables**, add `GROQ_API_KEY` with your key.
4. Deploy. Check `https://<your-project>.vercel.app/api/health` shows `"groq":true`.

Every push to GitHub redeploys the site and the function together.

Optional variables: `DAILY_CAP` (default 800 calls per day per server instance) and `ALLOWED_ORIGINS` (extra comma-separated sites allowed to call the API; the site itself, localhost and the extension are always allowed).

**Limits.** Groq's free tier allows only a few images per minute, because each image costs 2,048 input tokens. When Groq is rate-limited or down, or the daily cap is reached, the API returns 429 and Possessed falls back to its heuristics. The daily cap is counted per server instance, so it is a soft guard.

**How the function is built.** The handler source lives in `apps/web/server/`. `pnpm build:api` bundles it into one self-contained file, `apps/web/api/ai.js`, which is committed. A test fails if that file is out of date.

**Regenerating prebaked answers.** With a Groq key in `.env.local` and `pnpm dev` running, run `pnpm prebake`. It writes a draft to `scripts/output/haunted-hollow.generated.json` (git-ignored) and prints a review table. Copy only the entries you approve into `haunted-hollow.json`.

## License

MIT © 2026
