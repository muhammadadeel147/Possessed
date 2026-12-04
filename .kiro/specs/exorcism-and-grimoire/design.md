# Design Document

## Overview

The `Exorcism` class turns an audit into ordered fix tasks, runs them one at a time, re-audits in batches, and emits typed events. It has no DOM effects of its own. Scrolling and the cleansing wisp go through a `CleansingPort`, spirit banishing goes through an `onBanish` callback, and the audit function is injectable, so the orchestrator is tested with fake fixers and a fake audit. `createPossession(doc).ritual(options)` in `packages/core/src/index.ts` wires the real parts: `Cleansing`, `Toasts`, `banishSpirit`, `runAudit` and `buildGrimoire`.

## Architecture

```
createPossession().ritual(opts) ──► Exorcism ──► FixerRegistry.forRule(rule).fix(node)
        │                              │  ├─ CleansingPort.before / after   (host/cleansing.ts)
        │                              │  ├─ EventBus events                (exorcism/events.ts)
        │                              │  ├─ audit() every 5 tasks ─► possessionLevel, intensitiesFromAudit
        │                              │  └─ onBanish(id) ─► Toasts.show + banishSpirit (exorcism/banish.ts)
        ▼
 run(): summary ─► buildGrimoire ─► exportMarkdown / exportJson (grimoire/)
```

- Ordering: impact rank, then Void-coupled rules, then `image-alt` (0), other rules (1), `link-name` (2), then audit order. Images go before links because an image's new alt text often names the link around it.
- Batch re-audit scans the whole document, not only the touched nodes. This is simpler and keeps the level exact. The cost is one axe run per 5 tasks.
- Spirit intensity only falls: `next = min(current, current × now / baseline)`, where `baseline` comes from the first audit. At `now === 0` the spirit is banished once. The fade runs beside the ritual (`void Promise.resolve().then(onBanish)`).
- The Void re-read is delegated to `Void.reread(el)` when `spirits.get('void').active`.

## Components and Interfaces

`exorcism/orchestrator.ts`
- `planTasks(violations: Violation[], fixers: FixerRegistry, doc: Document): ExorcismTask[]`
- `class Exorcism { constructor(options: ExorcismOptions); run(): Promise<ExorcismSummary>; pause(); resume(); cancel(); undoAll(): Promise<number>; get fixes; get indirect; get latestAudit; get tasks; get isPaused; get isRunning; get signal }`
- `ExorcismOptions { doc; fixers; initialAudit?; audit?; pacingMs? (350); batchSize? (5); events?; spirits?; onBanish?; cleansing?; voidReread? (true); signal? }`
- `CleansingPort { before(el, signal): Promise<void>; after(el): void }`
- `ExorcismSummary { total, applied, failed, skipped, cancelled, levelBefore, levelAfter, startedAt, finishedAt, durationMs }`; `FixRecord { task, result }`; `IndirectRecord { task, reason }`.

`exorcism/events.ts`: `EventBus` with `on(type, listener): () => void`, `emit`, `clear`. A throwing listener is logged and never stops the ritual. Events: `audit:start`, `audit:done`, `level:change`, `spirit:intensity`, `spirit:banished`, `exorcism:start`, `fix:start`, `fix:done`, `fix:failed`, `exorcism:progress`, `exorcism:done`.

`exorcism/banish.ts`: `banishSpirit(spirits, id, motion, options?)` (600 ms fade by `requestAnimationFrame`, instant under reduced motion) and `banishedMessage(name)`.

`host/cleansing.ts`: `class Cleansing implements CleansingPort` with `CleansingOptions { follow? }` and `destroy()`. Constants: 900 ms wisp, 600 ms static outline, 40 particles maximum, 24 per fix, 350 ms wait after a smooth scroll.

`host/toast.ts`: `class Toasts { show(message, durationMs = 5000); get messages; destroy() }`.

`grimoire/`
- `buildGrimoire(input: BuildGrimoireInput): Grimoire`
- `exportMarkdown(g: Grimoire): string`, `htmlDiff(before, after): string | null`
- `exportJson(g: Grimoire): string`, `GRIMOIRE_SCHEMA = 'possessed-grimoire/1'`
- `copy.ts`: `ZERO_LEVEL_MESSAGE`, `DISCLAIMER`, `SOURCE_BADGE`, `levelSentence(level)`, shared with the consoles.

`index.ts`: `Possession.ritual(options: RitualOptions): Ritual` where `Ritual { exorcism; run(): Promise<{ summary; grimoire }>; undoAll(): Promise<number> }`.

## Data Models

- `Grimoire { url, title, startedAt, finishedAt, levelBefore, levelAfter, cancelled, fixes: GrimoireFix[], alsoCleansed: GrimoireIndirect[], unresolved: GrimoireUnresolved[], stats: GrimoireStats }`.
- `GrimoireFix` is a `FixResult` without `undo`, plus impact, WCAG criteria, description and help URL.
- `GrimoireUnresolved` carries `lesserHaunting` and up to 500 characters of HTML per node. The Markdown lists the first 5 nodes per rule.
- `GrimoireStats { fixes, needsReview, bySource, byImpact }`.
- `FixResult` (`fixers/types.ts`) holds the attribute-only change rule in its doc comment.

## Error Handling

- A fixer that throws becomes `fix:failed`; the run continues.
- Undo errors are logged and the remaining undos still run.
- A banish failure is logged and never blocks a fix.
- Listener errors are caught in `EventBus.emit`.
- `sleep()` checks `signal.aborted` before adding its abort listener, because a listener added to an already-aborted signal never fires. A unit test caught the earlier version, which waited out the full delay.
- Cancelling mid-batch still triggers a final audit, so `levelAfter` reflects the page as it stands.
- `Cleansing.after` skips elements with a zero-size rectangle, and falls back to the outline alone when no canvas context exists.

## Testing Strategy

- `exorcism/orchestrator.test.ts`: `planTasks` ordering and report-only exclusion; event order and levels; re-audit per batch; initial audit reuse; pause and resume; cancel mid-run; cancel during the pacing delay; failures; a link skipped when its image has alt text; cleansing calls that leave the element untouched; reverse-order `undoAll`; `run()` twice; spirits weaken and are banished at zero; inactive spirits left alone; Void re-read.
- `exorcism/orchestrator.prop.test.ts`: property "restores `documentElement.outerHTML` for any fix sequence and cancel point" over random DOMs, overlapping `title` writers, failing fixers and a random cancel point (150 runs, fixed seed 7). Its first run failed; the shrunk case was one `<p title="old">`, and the fix was the "never remove an attribute" rule in `fixers/types.ts`.
- `host/cleansing.test.ts`: outline overlay, reduced-motion 600 ms outline, hidden elements, scrolling rules, toast limits and hover pause, `banishSpirit` fade and instant path.
- `grimoire/grimoire.test.ts`: stats and ordering, `htmlDiff` trimming and fallback, Markdown sections, zero-level wording, "Also cleansed", cancelled note, a property that code fences never break whatever the HTML contains, and the JSON round trip.
- `tests/e2e/exorcism.test.ts`: on Haunted Hollow with non-local requests blocked, serious and critical nodes fall by at least 85%, the level ends below 25%, prebaked fixes exceed 10, the Markdown ends with the disclaimer, never says "fully accessible", and lists every detectable planted bug. A second test drives the dev ritual panel.
- Measured result in the build log: serious and critical nodes 43 → 0, Possession Level 99% → 0%.
- Not covered by a test: the exact "The Tremor has been banished" toast string through `ritual()`, the canvas particle count in a real browser, and a flash-rate check of the outline.

## Deviations from the brief

- **Re-audit scope.** The brief said "re-audits the affected scope". The code re-audits the whole page after every batch.
- **Event payloads.** `fix:start` and `fix:failed` carry a `task` description (`ExorcismTaskInfo`), not the DOM node. `fix:done` carries a `FixRecord`.
- **Extra Grimoire fields.** `cancelled` and `alsoCleansed` are additions. `unresolved` is a trimmed `GrimoireUnresolved[]`, not raw `Violation[]`, and `fixes` omit `undo`.
- **Extra ordering and skip rules.** Images before links, report-only rules not planned, and links named by their image skipped are not in the brief.
- **Planted-bug check.** The brief asked for an entry for every planted bug with an `expectedFix`. The e2e test checks only home-page bugs whose axe rule fires. `click-here-link` is excluded, because axe does not judge vague link text, and it stays in `planted-bugs.json` for the Void and human review.
- **Toast and level copy.** The toast text comes from `banishedMessage(spirit.name)`. The zero-level sentence lives in `grimoire/copy.ts` and is shared by the Markdown and the consoles.
