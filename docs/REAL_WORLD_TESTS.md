# Real-world tests

The extension was run on live public sites with `scripts/real-site-check.ts`: the real MV3 build in Chromium, all six spirits summoned and released, then an exorcism with **heuristics only** (cloud AI off, no prebaked answers), then undo. Run on 2026-12-04.

This is a two-site check, not the ten-site pass the Stage 11 brief planned.

## Results

| Site | Possession Level | Audit | Possess (5 spirits) | Leftovers after release | Exorcism | Undo | Page errors |
|---|---|---|---|---|---|---|---|
| news.ycombinator.com | 47% | 200 ms | 52 ms | none | 47% → 0%, 4 of 5 fixes | ok | none |
| en.wikipedia.org/wiki/Web_accessibility | 97% | 821 ms | 74 ms | none | 97% → 75%, 32 fixes in 4.3 s | ok | none |

"Leftovers" compares the `<html>` and `<body>` style attributes and the body text before possession and after release.

## Bugs found and fixed

The first Wikipedia run made the page **worse**: 97% → 99%, with 621 fixes over 73 seconds. An axe comparison before and after the exorcism showed why:

| Rule | Before | After (first run) |
|---|---|---|
| nested-interactive | 0 | 112 |
| target-size | 11 | 23 |
| link-name | 6 | 0 |
| color-contrast | 15 | 10 |

1. **Fake-button fixer nested controls.** Spans inside Wikipedia's links inherit the link's pointer cursor, so `findFakeButtons` treated them as clickable and gave them `role="button"`, which put a button inside a link 112 times. Fix: skip elements inside a real control, and ignore a pointer cursor that is only inherited from the parent.
2. **Target-size fixer crowded running text.** Padding small inline links in a sentence pushed into the neighbouring words, creating new spacing failures. WCAG 2.5.8 exempts inline targets in a sentence, so the fixer now leaves them alone. Standalone controls and links separated only by punctuation (such as footer lists) are still fixed.

Both are covered by `packages/core/src/fixers/real-site-regressions.test.ts`. After the fixes, Haunted Hollow still goes from 99% to 0% (all e2e tests pass).

## What remains on Wikipedia

The remaining 75% comes mostly from issues Possessed reports but does not fix automatically: colour contrast inside complex components, links distinguished only by colour (`link-in-text-block`) and a definition-list structure problem. They are listed in the Grimoire for a human to fix.

## Not yet tested

Strict-CSP sites, single-page apps, heavy cross-origin iframes, right-to-left languages, very long pages and sites with shadow DOM components.

Re-run with: `pnpm --filter @possessed/extension build:e2e`, then `npx tsx scripts/real-site-check.ts <url> [url...]`.
