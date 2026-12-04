# Devpost submission: POSSESSED

Ready to paste. Replace `https://possessed-rust.vercel.app` before submitting.

**Project name:** Possessed
**Tagline:** Your website is haunted by the barriers you built. Feel them. Then exorcise them.
**Hackathon:** Kiroween 2026
**Category:** Costume Contest

**Links**
- Live demo: `https://possessed-rust.vercel.app` (open `/seance` for the guided tour)
- Code: https://github.com/muhammadadeel147/Possessed
- Extension download: https://github.com/muhammadadeel147/Possessed/releases/tag/v1.0.0 (`possessed-extension.zip`)
- Install steps: `docs/INSTALL_EXTENSION.md`
- How we used Kiro: `docs/KIRO_USAGE.md`
- Blog post: `<BLOG_URL>`
- Social post: `<SOCIAL_URL>`

**Built with:** TypeScript, React, Vite, Tailwind CSS, Framer Motion, Radix UI, axe-core, dom-accessibility-api, culori, jsdiff, Vitest, fast-check, Playwright, Chrome Manifest V3, Chrome Prompt API (Gemini Nano), Groq (free tier), Vercel, Kiro.

---

## Inspiration

Most developers have never used their own site the way a screen reader user, a person with low vision or a person with a tremor does. Audit tools print a list of rule IDs. A list does not show you what it is like to look for a button with no name.

We wanted a tool that lets you feel the barrier first. Then it fixes the barrier. The spirits in Possessed are personifications of inaccessible design: missing alt text, low contrast, tiny targets, unlabelled buttons. The barrier is the monster, never the person.

## What it does

Possessed has three steps.

1. **Possess.** Six spirits overlay rough simulations of how people experience a page.
   - **The Fog:** low vision, with blur and contrast loss.
   - **The Drain:** colour vision deficiency (protanopia, deuteranopia, tritanopia, achromatopsia).
   - **The Tunnel:** tunnel vision, as with glaucoma.
   - **The Scramble:** dyslexia-like letter instability, updating at most 2.5 times a second.
   - **The Tremor:** motor tremor. The pointer shakes and small targets get missed. The keyboard is unaffected.
   - **The Void:** screen reader. The screen goes black, and the browser speaks and captions what a screen reader would announce: "Button. Button. IMG_9154.jpg, image. Link."
2. **Measure.** An axe-core audit against WCAG 2.2 A and AA produces a Possession Level from 0 to 100%.
3. **Exorcise.** Fixers repair violations live. Rules handle contrast, labels, page language and target size. A tiered AI layer writes alt text and accessible names. On our Haunted Hollow demo store, the exorcism takes serious and critical violations from 43 to 0 and the Possession Level from 99% to 0%, with 38 fixes.

The **Grimoire** records every fix with a before and after diff, a source badge (rule, prebaked, on-device, cloud, heuristic) and "needs review" flags. It exports as Markdown and JSON. Every fix can be undone.

Possessed never claims a page is "fully accessible". Automated tools catch only part of WCAG.

It ships three ways: a Chrome MV3 extension with a side-panel Séance Console, a web app (landing page, the Haunted Hollow demo store, an in-browser `/seance` demo with a five-step ritual tour and a `/grimoire/demo` report), and a possession-only bookmarklet.

## How we built it

- **Core engine.** `packages/core` is framework-agnostic TypeScript with no React and no `chrome.*` calls. It works on any `Document`. The extension and the web app are thin shells around it.
- **Reversibility.** Every spirit and fixer records what it changed and restores it exactly.
- **Tiered, free AI.** Cache, prebaked answers, confident heuristics, on-device Gemini Nano through Chrome's Prompt API, a free Groq fallback through one Vercel function, then heuristics. It costs $0 to run. Cloud AI is off by default in the extension, and no page content leaves the browser until the user turns it on.
- **Shadow DOM.** All injected UI lives in one `<possessed-root>` host, which is excluded from audits and text walkers.
- **Safety.** No effect flashes more than three times a second. All motion honours `prefers-reduced-motion` and a calm-mode toggle.
- **Tests.** About 276 unit and property tests, including 48 fast-check property tests across 9 files, and 25 Playwright end-to-end tests. They include extension tests in a real Chrome persistent context and a "self-exorcism" test: Possessed's own UI has 0 serious or critical axe violations.
- **Kiro.** Seven steering files drove the build from the first stage. The build ran stage by stage from a master prompt in the Kiro IDE. We wrote specs for stages 1 to 10 into `.kiro/specs` near the end, after the work was done. We added six agent hooks near the end (test-core-on-save, property-guard, ethics-copy-review, self-exorcism, scaffold-new-fixer, kiro-usage-log). The Playwright MCP server is configured in `.kiro/settings/mcp.json`. Details are in `docs/KIRO_USAGE.md`.

## Challenges

- **Mocks lied about the AI.** Running all 30 Haunted Hollow elements through real Groq found wrong answers no mock would: a 3px divider described as a candle product card, and a wishlist heart named "Add to Basket". Confident heuristics now answer those cases before any AI tier is asked.
- **Reversibility is easy to break.** Property tests found a Drain bug where possessing twice saved its own filter as the original, so exorcise never restored the page.
- **Choosing the right document.** Our first plan ran the controller in the parent page. Reading axe's source showed it would audit the parent, not the demo iframe, so the controller moved into the iframe.
- **Bundle size.** One value import pulled React and the whole engine into the extension's service worker (1.27 MB). Importing types only and marking the core package `sideEffects: false` brought it to about 4 KB.
- **Honest ethics.** Writing spooky copy that points only at barriers took real editing. An agent hook now reviews copy against our ethics rules on save.

## Accomplishments that we're proud of

- The Haunted Hollow exorcism: serious and critical violations from 43 to 0, Possession Level from 99% to 0%, 38 fixes, all reversible.
- Property tests that found real bugs and showed the smallest failing input: the Drain double-possess restore bug, the contrast fixer's unreachable target (black text on `rgb(0, 58, 252)` at 7:1) and an undo bug that reordered an attribute (a single `<p title="old">`).
- Possessed passes its own audit. The landing page, the Séance console and the Grimoire view have 0 serious or critical axe violations.
- A local Lighthouse run on the production build (mobile throttling) measured LCP 2.1 s, TBT 0 ms and CLS 0, with about 64 KB of gzipped JavaScript on the landing page.
- It runs for $0, and the demo works fully offline for AI through prebaked answers.

## What we learned

- Feeling a barrier teaches faster than reading a rule ID. The Void, with its four unnamed items, does more in 10 seconds than a report does.
- Test AI features against the real model early. Mocks only confirm what you already believe.
- A property test with a shrinker is a good bug report. It hands you the smallest input that fails.
- Steering files kept copy, colour tokens and accessibility rules consistent across a long build.
- Writing specs after the work is not the same as spec-driven development. We would write them first next time.

## What's next

- Stage 11 hardening: run Possessed against ten real sites and fix what breaks. We did not do this before submitting.
- Verify on-device AI on a machine with Gemini Nano. We have not yet tested that tier on real hardware.
- Chrome Web Store listing, so the extension no longer needs "Load unpacked".
- More fixers for the rules that are currently report-only.
- A CI step that posts the Grimoire on pull requests.

---

## Category

**Costume Contest** (a polished, haunting, unforgettable UI).

## Bonus prizes to enter

- **Blog post.** Publish `docs/BLOG_POST.md` on dev.to or Medium. It says it was written for the Kiroween Hackathon 2026. Add the URL above.
- **Social Blitz.** Publish `docs/SOCIAL_POST.md` with #KiroweenHackathon26 and link it above.
- **Student / Startup.** *Note for the author: decide whether you are eligible. Check the official rules on the Devpost page and enter only if you qualify. Leave this out if you do not.*

## Testing instructions for judges (free, no account)

1. Open `https://possessed-rust.vercel.app/seance` and press Next through the five-step tour: Fog, Drain, Tremor, Void, Exorcise.
2. Open `https://possessed-rust.vercel.app/grimoire/demo` to see a sample report.
3. Optional: install the extension from the v1.0.0 release zip (Chrome 116 or later; Developer mode, Load unpacked). Steps are in `docs/INSTALL_EXTENSION.md`.
4. On-device AI needs Chrome 138 or later with Gemini Nano. Without it, the demo uses prebaked answers and heuristics, so no key is needed.

## Limitations

- Stage 11 (hardening on ten real sites) was not done.
- On-device AI has not been verified on a machine with Gemini Nano.
- The extension is not on the Chrome Web Store yet.
- The spirits are rough simulations. They cannot replicate lived experience.
