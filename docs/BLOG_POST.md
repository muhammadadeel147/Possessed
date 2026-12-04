# I built a ghost that haunts inaccessible websites (with Kiro)

*I wrote this for the Kiroween Hackathon 2026. The project is called Possessed. Code: https://github.com/muhammadadeel147/Possessed. Try it: `https://possessed-rust.vercel.app`.*

Open a page with no labels and turn on a screen reader. You hear this:

"Button. Button. IMG_9154.jpg, image. Link."

That is all a screen reader user gets from a page like that. Four things, and none of them has a name. I wanted developers to hear that for themselves, so I built Possessed.

## The idea

Possessed is a Chrome extension and a web app. It lets you experience accessibility barriers on a page, then fixes them. The barrier is the monster. The person using the page is never the monster. Six "spirits" personify inaccessible design:

- **The Fog** for low vision: blur and contrast loss.
- **The Drain** for colour vision deficiency: protanopia, deuteranopia, tritanopia and achromatopsia.
- **The Tunnel** for tunnel vision, as with glaucoma.
- **The Scramble** for dyslexia-like letter instability, capped at 2.5 updates a second.
- **The Tremor** for motor tremor: the pointer shakes and small targets get missed. The keyboard still works.
- **The Void** for screen readers: the screen goes black and the browser speaks what a screen reader would announce.

Each spirit card says it plainly: this is a rough simulation and it cannot replicate lived experience.

Then comes the measuring. An axe-core audit against WCAG 2.2 A and AA produces a Possession Level from 0 to 100%. Then the exorcism: fixers repair what they can, the level falls, and the Void now reads "Add to cart, button." Every fix lands in the Grimoire, a report with a before and after diff, a source badge and "needs review" flags. It exports as Markdown and JSON. Possessed never says a page is "fully accessible". Automated tools catch only part of the problems.

On my deliberately broken demo store, Haunted Hollow, the exorcism takes serious and critical violations from 43 to 0, and the Possession Level from 99% to 0%, with 38 fixes. Every one can be undone.

## How I used Kiro

I should be exact about this, because it is easy to oversell.

**Steering carried the whole build.** I wrote seven steering files first: product, tech, structure, accessibility-ethics, design-system, spirits and ai-layer. The ethics file bans phrases like "suffer from" and gives approved copy: "The Tremor doesn't live in the hand. It lives in the 12-pixel button you shipped." The design file holds the colour tokens and says never to flash. Over a long build, the agent kept to both.

**The build ran stage by stage from a master prompt**, in the Kiro IDE. I did not write specs first. I wrote the specs for stages 1 to 10 into `.kiro/specs` near the end, and I added six agent hooks late too (test-core-on-save, property-guard, ethics-copy-review, self-exorcism, scaffold-new-fixer and a usage log). So this is not a story about spec-driven development. I used Playwright through MCP for visual checks, and the Kiro IDE agent did the work. I did not use the Kiro CLI, Kiro Web, Crew, custom agents or powers.

## The part I liked most: property tests

The best thing Kiro did for me was write property-based tests with fast-check, and then keep going when they failed. Three failures were real bugs:

1. **The Drain.** A test applied random sequences of possess and exorcise. It failed on the first run. Possessing the Drain twice saved its own filter as the "original", so exorcise never restored the page. The fix: save the original only on first possession.
2. **The contrast fixer.** The shrunk counterexample was black text on `rgb(0, 58, 252)` with a 7:1 target. The fixer searched toward black because the background looked dark. Only white could get close, at 6.97:1, so the fixer returned a colour that still failed. Now it searches both ways and, when the target is out of reach, returns the better of black and white.
3. **Undo.** The shrunk counterexample was one `<p title="old">`. A fix removed an attribute and put it back on undo, which moved it to the end of the tag. The DOM no longer matched the original. The rule "fixes change or add attributes, never remove one" is now in the fixer contract.

I would not have written those three inputs by hand. The shrinker handed them to me. There are 48 property tests across 9 files now, and `pnpm guard:props` runs them at 1,000 cases or more.

## The AI layer costs nothing

Possessed writes alt text and button names with a tiered pipeline: cache, prebaked answers, confident heuristics, on-device Gemini Nano through Chrome's Prompt API, a free Groq model behind one Vercel function, then heuristics. It costs $0 to run. In the extension, cloud AI is off by default, and no page content leaves the browser until the user opts in.

Testing with real Groq mattered. Mocks had passed everything. The real model described a 3px divider as a candle product card, and named a wishlist heart "Add to Basket", copying text from a nearby button. Confident heuristics now answer those cases before any AI is asked. A live run then found a heuristic bug too: five product images all got the section heading "Featured Collection" as alt text. Every AI answer in the Grimoire is labelled and flagged for human review.

## Possessed has to pass its own audit

A tool that preaches accessibility with an inaccessible UI is a joke. There is a Playwright "self-exorcism" test that runs axe on Possessed's own pages and console. It finds 0 serious or critical violations. The project has about 276 unit and property tests and 25 end-to-end tests, including tests that load the real extension in a Chrome persistent context.

## What is not done

I did not run the hardening stage on ten real sites. I have not verified on-device AI on a machine with Gemini Nano. The extension is not in the Chrome Web Store, so you install it with "Load unpacked" from the release zip. I would rather say that here than have you find it.

## Try it

Open `https://possessed-rust.vercel.app/seance` and press Next through the five-step tour: Fog, Drain, Tremor, Void, Exorcise. It takes about a minute and needs no install. The extension zip is on the [v1.0.0 release](https://github.com/muhammadadeel147/Possessed/releases/tag/v1.0.0). If you want to read more about the real conditions behind these simulations, start with the W3C Web Accessibility Initiative at w3.org/WAI.

If you build for the web, go hear your own page once. It takes ten seconds, and it changes what you ship.

*Written for the Kiroween Hackathon 2026. #KiroweenHackathon26*
