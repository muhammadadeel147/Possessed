# How we used Kiro: Possessed

Possessed was built in the Kiro IDE for Kiroween 2026, stage by stage, by the Kiro agent working from a master prompt (13 stage briefs) and seven steering files. This write-up says what each Kiro feature did, and where we used it late or not at all.

## At a glance

| Metric | Value |
|---|---|
| Stage briefs run | 11 of 13 (Stages 0–10 and 12; Stage 11, hardening on real sites, was skipped for time) |
| Specs in `.kiro/specs/` | 10 (Stages 1–10), written retrospectively |
| Spec tasks | 156 tasks: 114 done, 42 open and marked "(not done)" |
| Steering files | 7 (4 always included, 3 file-matched) |
| Agent hooks | 6, added at the end of the build |
| Unit and property tests | 276 (core 191, console 23, web 53, extension 9) |
| Property tests | 48 properties in 9 files, 9,370 generated cases per run; `pnpm guard:props` runs each at 1,000 or more |
| End-to-end tests | 25 Playwright tests, including the extension in a real Chrome profile |
| Bugs found by property tests | 3 real bugs, each with a shrunk counterexample (below) |
| Code | about 13,200 lines of TypeScript, plus 4,300 lines of tests |

## Spec-driven development

**What we actually did.** Each stage started from a brief in the master prompt. The brief stated goals, tests and a definition of done, and the agent turned it into a plan, built it and checked the definition of done before committing. We did not use the Kiro Spec mode workflow (requirements → design → tasks approval) while building. Near the end we wrote one spec per stage into `.kiro/specs/`, from the brief and the code that shipped. Each `requirements.md` says so in its first line. The tasks mark only what code or tests prove, and each design lists its deviations from the brief.

| Spec | Stage |
|---|---|
| `haunted-hollow` | 1. The deliberately inaccessible demo store |
| `spirit-framework` | 2. Shadow-root host, motion guard, Fog, Drain, Tunnel |
| `scramble-and-tremor` | 3. Scramble, Tremor, safety notice |
| `the-void` | 4. The screen reader experience |
| `audit-and-score` | 5. axe audit, Possession Level, spirit coupling |
| `rule-fixers` | 6. Rule-based fixers and the contrast algorithm |
| `free-ai-layer` | 7. Tiered free AI and the cloud function |
| `exorcism-and-grimoire` | 8. The ritual, cleansing, the Grimoire |
| `chrome-extension` | 9. MV3 extension and the shared Séance Console |
| `web-app-and-launch` | 10. Landing page, in-browser Séance, bookmarklet |

Writing the specs late was still useful: it was an audit. It found 42 brief items that were never built or never tested. The open tasks list them, for example a Tremor click-redirect unit test, a random-walk term in `tremorOffset`, and the `autoAudit` option, which is declared but never read.

**Where the design step changed the implementation.** These are real cases where reviewing the design against the code, before or during a stage, changed what we built:

- **Stage 10: where the Séance controller lives.** The brief said to run `createPossession` from the parent page against the iframe's document. Reading `runAudit` first showed that `axe.run` without an element context scans the document it was loaded in, so the parent would have audited the console instead of the store. The controller now runs inside the Haunted Hollow iframe and hands itself to the parent's console (`apps/web/src/seance/bridge.ts`).
- **Stage 9: where on-device AI runs.** The brief suggested an offscreen document. Chrome's documentation says the Prompt API is available to extensions from Chrome 138, and that a model download needs a user gesture in a visible page. So the model runs in the side panel and the content script asks for it over its port. The `offscreen` permission was dropped. This has not been verified on a device with Gemini Nano.
- **Stage 7: the cloud tier.** The brief said a Cloudflare Worker. Setup needed the wrangler CLI, so the tier moved to one Vercel function. A search then showed that Vercel can drop relative imports from function bundles, so the function is bundled into one committed file, with a test that fails if it goes stale.

## Steering

| File | Inclusion | Why |
|---|---|---|
| `product.md` | always | The product, the principles ($0 to run, reversible, honest output) and the judging criteria apply to every change. |
| `tech.md` | always | Stack, engineering rules (core stays framework-agnostic, one shadow host, everything reversible, ports for AI and speech) and commands. |
| `structure.md` | always | Where every file goes, naming, spirit IDs and fix sources. |
| `accessibility-ethics.md` | always | Framing rules and banned phrases for all copy, plus the WCAG targets for Possessed's own UI. |
| `design-system.md` | fileMatch: `apps/**/*.tsx`, `apps/**/*.css`, core host and spirits | Colour tokens, type, motion durations and voice, needed only when UI is touched. |
| `spirits.md` | fileMatch: core spirits, host, spirit coupling | The spirit contract, filter matrices, the Void's announcement formats and the coupling rules. |
| `ai-layer.md` | fileMatch: core AI, AI fixers, the server function | Tier order, prompts and post-processing rules. |

How steering kept the work consistent:

- **Contrast.** `design-system.md` says to verify that `--fog` reaches 7:1 and to lighten it if not. The console checked it against its raised surfaces and lightened it to `#b9b4c4`, and `--blood` to `#ff6b81`. The comments in `packages/console/src/ui/console.css` record why.
- **Flashing.** `accessibility-ethics.md` caps the Scramble at 400 ms per update and bans flashing above 3 Hz. The Scramble preview on the landing page updates every 450 ms. The hero grain was first written to shift 3.3 times a second and was slowed to 2.
- **Copy.** The ethics rules shaped every spirit note and the tour copy. Two unit tests now fail if banned phrases appear in the spirit cards or the tour (`apps/web/src/landing/landing.test.ts`, `apps/web/src/seance/seance.test.ts`).
- **Honest output.** `product.md` says never to claim a page is "fully accessible". The Grimoire's zero-level message is "No spirits detected by automated checks. Now invite a human exorcist: test with a real screen reader."

## Agent hooks

All six hooks are in `.kiro/hooks/` and were added at the end of the build, so none of them caught a problem during it. They guard future work.

| Hook | Trigger | What it does |
|---|---|---|
| `test-core-on-save` | File saved under `packages/core/src` (not tests) | Runs `vitest related` on the file and asks the agent to fix failures first. |
| `property-guard` | Colour maths, score, scramble core or AI prompts saved | Runs `pnpm guard:props` (every property at 1,000+ cases) and reports shrunk counterexamples. |
| `ethics-copy-review` | `.tsx` in `apps/` or the console, Markdown in `docs/`, or `README.md` saved | Reviews the text against `accessibility-ethics.md`. |
| `self-exorcism` | UI file saved in the web app, the console or the side panel | Runs `pnpm test:self` (axe on Possessed's own screens). |
| `scaffold-new-fixer` | New file in core `fixers/` or `spirits/` | Scaffolds it to the contract, registers it and adds an undo property test. |
| `kiro-usage-log` | Agent stops | Adds a dated bullet to this log when a feature changed. |

The hooks' file-path matchers were checked against both Windows and POSIX paths before commit. To support `property-guard`, every property test now gets its run count from `runs()` (`packages/core/src/test-support/runs.ts`), so a guard run can raise them all. Fast-check's per-test `numRuns` overrides its global setting, so a global setting could not do this.

## Property-based testing

fast-check property tests protect every pure algorithm and every undo path:

| File | Invariants |
|---|---|
| `spirits/reversibility.prop.test.ts` | Any sequence of possess, intensity and exorcise calls on Fog, Drain and Tunnel restores the document. |
| `spirits/scramble.prop.test.ts` | Word lengths, first and last letters and all non-word tokens are unchanged; words under 4 letters are untouched. |
| `spirits/tremor.prop.test.ts` | Offset never exceeds the maximum amplitude; amplitude never decreases as intensity rises; small at near-zero intensity; always defined. |
| `audit/score.prop.test.ts` | Level stays in 0–100, rises when a violation is added, falls when one is removed, ignores order, and ignores best-practice findings. |
| `audit/spirit-coupling.prop.test.ts` | Intensities stay in 0–1; exactly six spirits; no related violations means banished. |
| `color/contrast.prop.test.ts` | The fixed colour meets the target; hue stays within 10° unless the result is black or white; output is always valid; passing colours are unchanged; the best extreme is returned when the target is unreachable; apply then undo restores `outerHTML`. |
| `exorcism/orchestrator.prop.test.ts` | For any fix sequence and cancel point, undo restores `documentElement.outerHTML`. |
| `ai/prompts.prop.test.ts` | Post-processed AI text is null or obeys every rule: length caps, no "image of", no generic words, one line. |
| `ai/describe.prop.test.ts` | The tiered AI always returns a usable answer when other tiers fail at random, uses the first good tier and respects the cloud opt-out. |

Three real bugs, found on the first run of their properties:

1. **The Drain never restored the page** (Stage 2). Calling `possess` twice saved the Drain's own filter as the "previous" filter. Fix: save the original only on first possession.
2. **The contrast fixer returned a failing colour** (Stage 6). Shrunk counterexample: black text on `rgb(0, 58, 252)` with a 7:1 target. It only searched towards black, but only white could get close (6.97:1). Fix: search both directions, and when the target is unreachable return whichever extreme scores higher.
3. **Undo moved attributes** (Stage 8). Shrunk counterexample: one `<p title="old">`. A fix that removed an attribute and re-added it on undo moved it to the end of the tag. Fix: the fixer contract now says to change or add attributes, never remove them.

## MCP

`.kiro/settings/mcp.json` configures the Playwright MCP server. In practice the browser checks in this log ran through Playwright directly: e2e tests, plus screenshot scripts that the agent read back to review the landing page, the Séance layout and the Grimoire. The Stage 10 screenshot review found the tour card being scrolled out of view, and it was fixed. The planned real-site pass over ten public sites, which would have used MCP, was part of the skipped Stage 11.

## Vibe and spec

- **Vibe:** Stage 0 (bootstrap) and Stage 12 (submission documents), where there was nothing to verify against but the result itself.
- **Brief-driven, with a definition of done:** Stages 1–10. Each brief named its tests and acceptance checks. The agent built against those and ran them before every commit. The retrospective specs record the same requirements in Kiro's format.
- **Sub-agents:** at the end, Kiro sub-agents wrote the ten specs and the submission drafts in parallel, each told to mark only what the code proves.

## Other Kiro surfaces

Only the Kiro IDE agent was used, with steering, hooks and sub-agents. We did not use Kiro CLI, Kiro Web, Kiro Crew, custom agents or powers.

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
- **Stage 8 — exorcism and Grimoire.** The undo property test (random DOMs, overlapping fixes, random cancel points) failed on its first run. Shrunk counterexample: one `<p title="old">`. A fix that removed an attribute and re-added it on undo moved it to the end of the tag, so the page no longer matched. The rule "fixes change or add attributes, never remove one" is now written into the fixer contract. A unit test also caught a real cancel bug: an abort listener added to an already-aborted signal never fires, so stopping during the pause between fixes still waited out the full delay. On Haunted Hollow, prebaked answers plus heuristics took serious and critical problems from 43 to 0 and the Possession Level from 99% to 0%. The Grimoire then says "No spirits detected by automated checks", never "fully accessible".
- **Stage 9 — Chrome extension and Séance Console.** The console UI moved into a shared package (`packages/console`) so the web demo can reuse it. The first build of the service worker was 1.27 MB because one value import from the console pulled in React and the whole core engine. Importing only types and marking `packages/core` as `sideEffects: false` brought it to about 4 KB. A Playwright test loads the real extension in a persistent context: the side panel runs the exorcism on Haunted Hollow (99% to 0%, 38 fixes), and an axe self-audit of the console finds 0 serious or critical violations.
- **Stage 10 — web app.** The first plan ran the Séance controller in the parent page against the iframe's document. Reading `runAudit` showed axe would then audit the parent instead, because `axe.run` scans the document it was loaded in when no element is given. The controller now lives in the iframe and is handed to the parent's console. Code splitting moved axe-core out of the entry chunk: the landing page loads about 64 KB of gzipped JavaScript. A local Lighthouse run on the production build (mobile throttling) measured LCP 2.1 s, TBT 0 ms and CLS 0 (a performance score of about 99) with no failing accessibility audits. The self-exorcism e2e test finds 0 serious or critical violations on `/`, the `/seance` console and `/grimoire/demo`.
- **2026-12-04 — agent hooks.** Added six hooks in `.kiro/hooks/` and `pnpm guard:props`, which raises every property test to at least 1,000 fast-check runs. Hooks helped most: their path matchers were checked against Windows and POSIX paths before use.
- **2026-12-04 — specs and release.** Kiro sub-agents wrote ten retrospective specs in parallel; marking only what the code proves left 42 tasks open, which is the honest gap list. Release v1.0.0 was published with the extension zip.
- **2026-12-04 — CI green and Séance scroll fix.** Fixed two CI-only test failures and a page scroll on `/seance`. Hooks helped most: the self-exorcism hook re-ran the axe audit after the CSS fix (5/5 passed), and ethics-copy-review checked each doc saved.
- **2026-12-04 — live deploy verified.** The web e2e suite ran against the live Vercel site; the hero test exposed captions too brief to read, now held at least 1.2 s. The self-exorcism hook re-ran axe after the fix (5/5 passed).
- **2026-12-04 — first real sites.** Running the extension on Wikipedia showed the exorcism raising the level (97% → 99%): 112 nested-interactive and 12 new target-size violations. Both fixers fixed with regression tests; now 97% → 75%. The test-core-on-save hook ran the related tests after each fixer edit.
- **2026-12-04 — demo video.** A scripted pipeline (`scripts/video/`) records the live site with Playwright, voices the narration with Windows TTS, and joins them with ffmpeg plus SRT captions (2:53). Steering helped most: ethics rules shaped the narration.
