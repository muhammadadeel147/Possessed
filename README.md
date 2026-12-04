<p align="center"><img src="apps/web/public/og.png" alt="Possessed: your website is haunted by the barriers you built. A Possession Level meter falls from 99% to 0%." width="800"></p>

# POSSESSED

> Your website is haunted by the barriers you built. Feel them. Then exorcise them.

[![CI](https://github.com/muhammadadeel147/Possessed/actions/workflows/ci.yml/badge.svg)](https://github.com/muhammadadeel147/Possessed/actions/workflows/ci.yml) [![License: MIT](https://img.shields.io/badge/license-MIT-7CFFB2.svg)](LICENSE) [![Release](https://img.shields.io/github/v/release/muhammadadeel147/Possessed?color=9D8CFF)](https://github.com/muhammadadeel147/Possessed/releases/latest)

Possessed lets developers feel the accessibility barriers on a web page, then fixes them. Six "spirits" simulate how people with disabilities experience the page. An axe-core audit measures how possessed it is. The exorcism repairs what it can, live and undoably, and the Grimoire records every fix for human review.

Built for **Kiroween 2026**, Costume Contest category, with the Kiro IDE.

## Try it in 60 seconds

1. **No install:** open **https://possessed-rust.vercel.app/seance?tour** and press **Begin the tour**. Five steps (Fog, Drain, Tremor, Void, Exorcise) take about two minutes; just press Next.
2. **Chrome extension:** download `possessed-extension.zip` from the [latest release](https://github.com/muhammadadeel147/Possessed/releases/latest), unzip it, open `chrome://extensions`, turn on **Developer mode**, click **Load unpacked** and pick the folder. Click the Possessed icon on any page. Details: [docs/INSTALL_EXTENSION.md](docs/INSTALL_EXTENSION.md).
3. **Bookmarklet:** on https://possessed-rust.vercel.app, drag **Possess** to your bookmarks bar. It possesses and audits any page (no AI, no fixes); sites with a strict Content Security Policy block it.

Everything is free to run. The demo store works with no network AI at all.

## The spirits

Each spirit personifies a design decision, never a person. Every card says: "This is a rough simulation. It cannot replicate lived experience."

| Spirit | Simulates | Feeds on |
|---|---|---|
| The Fog | Low vision | Low-contrast text |
| The Drain | Colour vision deficiency (protanopia, deuteranopia, tritanopia, achromatopsia) | Meaning carried by colour alone |
| The Tunnel | Tunnel vision / glaucoma | Pages without landmarks or skip links |
| The Scramble | Dyslexia-like letter instability (at most 2.5 updates a second) | Missing language tags, dense text |
| The Tremor | Motor tremor: the pointer shakes and small targets get missed; the keyboard is unaffected | Tiny targets |
| The Void | A screen reader: the page goes black and the browser speaks what a screen reader would announce, with captions | Missing alt text and unlabelled buttons |

| | |
|---|---|
| ![The Fog on Haunted Hollow, with the ritual tour](docs/screenshots/spirit-fog.png) | ![The Drain (protanopia) on Haunted Hollow](docs/screenshots/spirit-drain.png) |
| ![The Void: black screen with captions and the keyboard help](docs/screenshots/spirit-void.png) | ![The landing page hero reading a product card aloud](docs/screenshots/hero-void-captions.png) |

## The exorcism and the Grimoire

The audit runs axe-core against WCAG 2.2 A and AA and turns the result into a **Possession Level** from 0 to 100%. The exorcism then fixes violations one by one: contrast, form labels, page language and target size by rule, alt text and button names by AI. Each fix plays a cleansing effect, the page is re-audited after every five fixes, and spirits weaken as their barriers go. On Haunted Hollow it takes serious and critical violations from 43 to 0 and the level from 99% to 0% with 38 fixes. Every fix can be undone exactly.

The **Grimoire** lists each fix with its before and after markup, its source (rule, prebaked, on-device AI, cloud AI or heuristic) and a "needs review" flag, and exports Markdown and JSON. See the [sample Grimoire](https://possessed-rust.vercel.app/grimoire/demo). A 0% level means automated checks found nothing more, not that the page is accessible, and Possessed says so every time.

| | |
|---|---|
| ![The exorcism running, with the feed of cleansed fixes](docs/screenshots/exorcism-running.png) | ![The sample Grimoire with a before and after diff](docs/screenshots/grimoire.png) |

## How it works

```mermaid
flowchart LR
  page["Any web page"] --> core
  subgraph core["packages/core (no React, no chrome.*)"]
    spirits["Spirits in one shadow-DOM host"]
    audit["axe-core audit → Possession Level"]
    fixers["Rule fixers + AI fixers"]
    ai["Tiered AI"]
    grimoire["Grimoire"]
  end
  core --> console["packages/console: Séance Console (React)"]
  console --> ext["Chrome extension: side panel + content script"]
  console --> web["Web app: /seance with Haunted Hollow in an iframe"]
  core --> bm["Bookmarklet: spirits + audit"]
  ai -.-> nano["Chrome Prompt API (Gemini Nano)"]
  ai -. "opt-in" .-> api["Vercel function /api → Groq free tier"]
```

More detail in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Free AI tiers and privacy

Alt text and button names come from the first tier that gives a usable answer:

1. **Cache** (in memory in the web demo, `chrome.storage.local` in the extension)
2. **Prebaked** answers for the Haunted Hollow demo, so the judges' demo needs no AI at all
3. **Confident heuristics** for clear cases such as icon hints and thin dividers, because real Groq testing got exactly these wrong
4. **On-device** Gemini Nano through Chrome's Prompt API, when your device supports it
5. **Cloud**: a small Vercel function at `/api` that calls Groq's free tier
6. **Heuristics** from filenames, icon class names and nearby text

Every AI or heuristic fix is marked "needs review". The cloud tier is **off by default in the extension**. When it is on, page snippets and downscaled images are sent to Groq through the Possessed function. The web demo uses it by default, because the demo store holds no private content. The Groq key lives only in the server's environment.

## Ethics

The barrier is the monster, never the person. Possessed never portrays disabled people as ghosts, curses or victims. The spirits are inaccessible design decisions: faint text, missing alt text, unlabelled buttons, 12-pixel targets. The simulations are rough and cannot replicate lived experience. Automated tools find only some accessibility problems, so test with real assistive technology and with disabled people. Further reading: [W3C WAI](https://www.w3.org/WAI/fundamentals/accessibility-intro/).

Possessed holds itself to WCAG 2.2 AA with AAA contrast for body text, full keyboard support, reduced motion and nothing that flashes. A "self-exorcism" end-to-end test fails if its own screens have any serious or critical axe violation.

## Built with Kiro

Seven steering files set the stack, the design system, the spirit contract and the ethics rules for every change. The build ran stage by stage from a master prompt. fast-check property tests found three real bugs, each with a shrunk counterexample. Ten specs and six agent hooks live in `.kiro/`. The full account, including what we did late, is in [docs/KIRO_USAGE.md](docs/KIRO_USAGE.md).

## Development

```bash
pnpm install
pnpm dev            # web app (also serves /api locally)
pnpm dev:ext        # Chrome extension (watch)
pnpm test           # unit + property tests (276)
pnpm test:e2e       # Playwright e2e (25), including the extension
pnpm test:self      # Possessed's own axe audit
pnpm guard:props    # every property test at 1,000+ cases
pnpm lint
pnpm typecheck
pnpm build          # production build
pnpm build:api      # rebundle the /api Vercel function after changing apps/web/server
pnpm package:ext    # build the extension and zip it to possessed-extension.zip
pnpm demo:grimoire  # re-record the sample Grimoire and landing excerpt (needs the dev server)
pnpm screenshots    # re-capture docs/screenshots (needs the dev server)
pnpm og             # re-render the Open Graph image
```

The bookmarklet (`apps/web/public/bookmarklet.js`) is generated by the web app's Vite config whenever the dev server starts or the app builds, and is git-ignored.

**Project structure:** `packages/core` (engine), `packages/console` (shared Séance Console), `apps/extension` (Chrome MV3), `apps/web` (landing, Haunted Hollow, Séance, Grimoire, the `/api` function), `scripts/`, `tests/e2e/`, `.kiro/` (steering, specs, hooks, MCP settings).

## Setting up the cloud AI tier

The cloud tier is optional. Without it, Possessed uses the other tiers, and the Haunted Hollow demo still works fully offline.

You need a free [Groq API key](https://console.groq.com/keys). The key is a server-side environment variable only. It never goes in the repo, the browser bundle or the extension.

**Local development**

1. Copy `apps/web/.env.example` to `apps/web/.env.local` (git-ignored) and put your key in it.
2. Start the dev server (`pnpm dev`). Vite serves `/api/*` with the same handler Vercel runs.
3. Check it: open `http://localhost:5173/api/health`. You should see `"groq":true`.

**Deploying on Vercel (no CLI needed)**

1. On [vercel.com](https://vercel.com), choose **Add New → Project** and import this GitHub repo.
2. Set **Root Directory** to `apps/web`. Vercel detects Vite and pnpm.
3. Under **Environment Variables**, add `GROQ_API_KEY` with your key.
4. Deploy. Check `https://<your-project>.vercel.app/api/health` shows `"groq":true`.
5. Open `/seance` and `/grimoire/demo` directly and refresh them, to confirm the SPA fallback in `vercel.json`.

Canonical and Open Graph URLs use Vercel's production domain automatically (`VERCEL_PROJECT_PRODUCTION_URL`). Set `SITE_URL` to override it, for example for a custom domain.

Every push to GitHub redeploys the site and the function together.

Optional variables: `DAILY_CAP` (default 800 calls per day per server instance) and `ALLOWED_ORIGINS` (extra comma-separated sites allowed to call the API; the site itself, localhost and the extension are always allowed).

**Limits.** Groq's free tier allows only a few images per minute, because each image costs 2,048 input tokens. When Groq is rate-limited or down, or the daily cap is reached, the API returns 429 and Possessed falls back to its heuristics. The daily cap is counted per server instance, so it is a soft guard.

**How the function is built.** The handler source lives in `apps/web/server/`. `pnpm build:api` bundles it into one self-contained file, `apps/web/api/ai.js`, which is committed. A test fails if that file is out of date.

**Regenerating prebaked answers.** With a Groq key in `.env.local` and the dev server running, run `pnpm prebake`. It writes a draft to `scripts/output/haunted-hollow.generated.json` (git-ignored) and prints a review table. Copy only the entries you approve into `haunted-hollow.json`.

## Limitations

- Automated checks catch only part of WCAG. A 0% Possession Level is not a claim of accessibility.
- The simulations are approximations, not medical models.
- On-device AI follows Chrome's documentation but has not been verified on a machine with Gemini Nano.
- Only two live sites have been tested so far (Hacker News 47% → 0%, Wikipedia 97% → 75%; see [docs/REAL_WORLD_TESTS.md](docs/REAL_WORLD_TESTS.md)). The planned ten-site pass (Stage 11) was not done, so expect rough edges on complex pages: closed shadow DOM, cross-origin iframes and single-page apps.
- The cloud tier's daily cap is counted per server instance, so it is a soft limit. Groq's free tier allows only a few images per minute.
- The extension is not on the Chrome Web Store yet; it installs unpacked.

## Credits

Accessibility engine: [axe-core](https://github.com/dequelabs/axe-core) (MPL-2.0). Fonts: IM Fell English SC, Inter and JetBrains Mono (SIL Open Font License), self-hosted. Free AI through [Groq](https://groq.com). Built with [Kiro](https://kiro.dev).

## License

MIT © 2026 Muhammad Adeel
