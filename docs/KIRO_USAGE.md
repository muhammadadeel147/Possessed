# How we used Kiro — Possessed

> This log is maintained throughout the build. It feeds the final write-up for the Kiroween 2026 submission.

---

## Running log

- **Stage 0 — bootstrap.** Steering files (`product`, `tech`, `structure`, `accessibility-ethics`, `design-system`, `spirits`, `ai-layer`) were read first and drove every config choice: strict TypeScript, pnpm workspaces, Tailwind tokens from `design-system.md`, self-hosted fonts.
- **Stage 1 — Haunted Hollow.** `planted-bugs.json` was written alongside the store, and a Playwright + axe test proves the haunting is real: 43 violation nodes on the home page across 7 required rule types.
- **Stage 2 — spirit framework.** The reversibility property test (fast-check, random operation sequences on Fog/Drain/Tunnel) failed on its first run. Calling `possess` twice on the Drain saved its own filter as the "previous" one, so exorcise never restored the page. Fix: save the original filter only on first possession.
- **Stage 3 — Scramble and Tremor.** Property tests on `scrambleWord` (length, boundary letters, punctuation) and `tremorOffset` (magnitude ≤ max amplitude, monotonic in intensity) ran 500–1,000 cases each.
- **Stage 4 — the Void.** The announcer formats come straight from `spirits.md` ("Add to cart, button", "IMG_4821.jpg, image").
- **Stage 5 — audit and score.** Property tests pinned the Possession Level: always 0–100, monotonic when adding or removing violations, independent of order.
- **Stage 6 — contrast fixer.** The contrast property test found a real bug. Shrunk counterexample: black text on `rgb(0, 58, 252)` with target 7:1. The fixer only searched toward black because the background "looked" dark-ish, but only white could get close (6.97:1), so it returned a failing colour. Fix: search both directions, and when the target is unreachable return whichever of black or white scores higher. The e2e test also caught that the audit returned no element references (`elementRef` was off) and ran two axe scans at once, which axe forbids.
- **Stage 7 — free AI layer.** Steering `ai-layer.md` defined the tier order and post-processing rules; `postProcess` passed a 2,000-run property test. Mid-stage the cloud tier moved from a Cloudflare Worker to a single Vercel function so setup needs no CLI. A web search found that Vercel can drop relative imports from function bundles, so the function is now bundled into one file, with a test that fails if it goes stale.
- **Stage 7 — testing with real Groq.** Running all 30 Haunted Hollow elements through Groq showed three wrong answers the mocks could never catch. A 3px divider was described as a candle product card, because the model sees the full source image. A heart icon with class `hh-wishlist-btn` became "Add to Basket", copied from nearby text. The header cart icon became "Add to cart". Fix: thin images and elements with a clear icon hint now get a reviewed answer before any AI tier is asked. A live browser run then found a heuristic bug the unit test had missed: five product images all got the section heading "Featured Collection" as alt text, because the context builder stopped at the image's own (textless) link. With both fixes, the home page reached zero WCAG violations using live Groq plus heuristics, with no prebaked answers.
