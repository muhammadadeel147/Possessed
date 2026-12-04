# Requirements Document

> Written retrospectively on 2026-12-04 from the Stage 8 brief in the master prompt and the code that shipped. The build itself ran from the stage brief and the steering files, not from this document.

## Introduction

The Exorcism is the ritual that repairs a page's accessibility violations one at a time while the user watches. It plans fixes from an axe audit, applies them in a deliberate order, re-audits as it goes, weakens the active spirits (the simulations of how people with disabilities meet a page), and finally produces the Grimoire: a report of every fix with before and after HTML, its source and its review flag. Spirits personify inaccessible design, so the copy talks about barriers being cleared, never about people.

The code lives in `packages/core/src/exorcism/` (`orchestrator.ts`, `banish.ts`, `events.ts`), `packages/core/src/host/cleansing.ts` and `toast.ts`, `packages/core/src/grimoire/` (`report.ts`, `export-markdown.ts`, `export-json.ts`, `copy.ts`) and the `ritual()` method of `createPossession` in `packages/core/src/index.ts`.

## Requirements

### Requirement 1: Plan and order the fixes

**User Story:** As a developer, I want the most severe and most audible barriers fixed first, so that the early part of the ritual has the biggest payoff.

#### Acceptance Criteria

1. WHEN the ritual starts THEN the system SHALL plan one task per violating node whose rule has a fixer, ordered critical, serious, moderate, minor.
2. WHEN two tasks have the same impact THEN the system SHALL place rules coupled to the Void spirit first, and then `image-alt` before other rules and `link-name` last.
3. IF a rule is handled only by the report-only fixer (for example heading order or landmarks) THEN the system SHALL NOT create a task for it, and the violation SHALL stay in the Grimoire's unresolved list.
4. WHEN a `fake-button` fixer is registered THEN the system SHALL add one task per clickable element that keyboards cannot reach.
5. WHEN an `initialAudit` is supplied THEN the system SHALL plan from it. WHEN none is supplied THEN the system SHALL audit first.

### Requirement 2: Run, pace and report progress

**User Story:** As a user watching the ritual, I want a steady pace and clear events, so that I can follow each fix and the console can update live.

#### Acceptance Criteria

1. WHEN `run()` is called THEN the system SHALL emit `exorcism:start { total, levelBefore }`, then for each applied fix `fix:start`, `fix:done` and `exorcism:progress { done, total, level }`, and finally `exorcism:done { summary }`.
2. WHEN a fixer throws THEN the system SHALL emit `fix:failed { task, error }`, count the failure, and continue with the next task.
3. WHEN `pacingMs` is not set THEN the system SHALL wait 350 ms between fixes. WHEN `pacingMs` is 0 (fast mode, tests) THEN it SHALL NOT wait.
4. WHEN `run()` is called a second time THEN the system SHALL return the same promise and SHALL NOT apply fixes twice.
5. WHEN a task's element has left the page THEN the system SHALL skip it.
6. WHEN a `link-name` task's link contains an image that now has non-empty alt text THEN the system SHALL skip the fix and record the link as "Also cleansed" with the reason.
7. WHEN the run ends THEN the summary SHALL hold `total`, `applied`, `failed`, `skipped`, `cancelled`, `levelBefore`, `levelAfter`, timestamps and duration.

### Requirement 3: Pause, resume, cancel and undo

**User Story:** As a user, I want to stop the ritual or take every change back, so that I stay in control of my page.

#### Acceptance Criteria

1. WHEN `pause()` is called THEN the system SHALL finish the current fix and wait before the next one. WHEN `resume()` is called THEN it SHALL continue.
2. WHEN `cancel()` is called or the supplied `AbortSignal` aborts THEN the system SHALL stop before the next fix, re-audit, and report `cancelled: true`.
3. WHEN cancellation happens during the pause between fixes, or while paused THEN the system SHALL return at once and SHALL NOT wait out the delay.
4. WHEN `undoAll()` is called THEN the system SHALL cancel a running exorcism, call every fix's `undo` in reverse order, and return the number undone.
5. WHEN the ritual from `createPossession().ritual()` calls `undoAll()` THEN it SHALL re-audit and return the new Possession Level.
6. FOR ANY random document, random fix sequence and random cancel point, `run()` followed by `undoAll()` SHALL restore `documentElement.outerHTML` exactly.
7. Fixers SHALL change or add attributes and SHALL NOT remove an existing one, because re-adding a removed attribute on undo moves it to the end of the tag.

### Requirement 4: Re-audit and weaken the spirits

**User Story:** As a user, I want the Possession Level and spirit strength to fall as barriers disappear, so that I can see the effect of each batch.

#### Acceptance Criteria

1. WHEN 5 tasks have been processed (`batchSize`, default 5), and at the end of the run, THEN the system SHALL audit the whole page again and emit `level:change` when the Possession Level differs.
2. WHEN a re-audit completes THEN each active spirit's intensity SHALL become the lower of its current value and current × (audit-derived intensity now / intensity at the start of the run), emitting `spirit:intensity`. An intensity SHALL NOT rise during the ritual.
3. WHEN a spirit's related violations reach zero THEN the system SHALL emit `spirit:banished` once, call `onBanish`, and SHALL NOT wait for the fade to finish before the next fix.
4. WHEN a spirit is not active THEN the ritual SHALL NOT change it.
5. WHEN the Void is active and `voidReread` is not false (default true) THEN the system SHALL ask the Void to re-read each fixed element after its fix.

### Requirement 5: Cleansing effect and banish moment

**User Story:** As a user, I want each fix to feel acknowledged without disturbing the page or my eyes, so that the ritual is satisfying and safe.

#### Acceptance Criteria

1. WHEN a fix has been applied THEN `Cleansing.after` SHALL draw a 2px ectoplasm outline as an overlay rect in the shadow host and SHALL NOT change the fixed element's own styles.
2. WHEN motion is allowed THEN the system SHALL also rise at most 40 canvas particles from the element's rectangle over 900 ms, driven by `requestAnimationFrame`, with the outline fading in and out once.
3. WHILE reduced motion or calm mode is on THEN the system SHALL show a static outline for 600 ms and no particles.
4. WHEN `follow` is on (default) and the element is out of view THEN `Cleansing.before` SHALL scroll it to the centre, smoothly with motion allowed and instantly under reduced motion. IF the element is already in view or the signal is aborted THEN it SHALL NOT scroll.
5. WHEN a spirit is banished THEN `createPossession().ritual()` SHALL show a toast "<spirit name> has been banished" (for example "The Tremor has been banished") and fade the spirit's intensity to zero before exorcising it. Under reduced motion the removal SHALL be instant.
6. WHEN a toast is shown THEN it SHALL sit in a polite live region, show at most two at a time, dismiss after 5 s, and pause while hovered or focused.

### Requirement 6: The Grimoire report

**User Story:** As a developer, I want a record of every fix and what is left, so that I can review the AI's work and plan the human follow-up.

#### Acceptance Criteria

1. WHEN the ritual ends THEN `buildGrimoire` SHALL produce `url`, `title`, `startedAt`, `finishedAt`, `levelBefore`, `levelAfter`, `cancelled`, `fixes`, `alsoCleansed`, `unresolved` and `stats`.
2. WHEN a fix is recorded THEN it SHALL hold its rule id, impact, WCAG criteria, selector, `data-hh-id` when present, source (`rule`, `prebaked`, `on-device`, `cloud` or `heuristic`), `needsReview`, note, and the before and after HTML, and SHALL NOT hold the `undo` function.
3. WHEN stats are computed THEN they SHALL count fixes, fixes needing review, fixes by source and fixes by impact.
4. WHEN unresolved violations are listed THEN they SHALL come from the final audit, with WCAG failures before best-practice "lesser hauntings", each ordered by impact.

### Requirement 7: Markdown and JSON export

**User Story:** As a team lead, I want the Grimoire as readable Markdown and as JSON, so that I can read it and feed it to other tools.

#### Acceptance Criteria

1. WHEN `exportMarkdown` runs THEN the output SHALL start with a summary table (times, fixes, review count, sources, impacts, unresolved count), then list each fix with rule, WCAG criteria, selector, source badge, review flag and a `diff` code block, then "Also cleansed", then "Spirits that need a human exorcist".
2. WHEN only the opening tag changed THEN the diff SHALL show only the changed attributes, produced with `createTwoFilesPatch` from `diff`. WHEN children changed THEN it SHALL fall back to a whole-line diff. WHEN nothing changed THEN it SHALL print "No DOM change.".
3. WHEN the content contains backticks THEN the code fence SHALL be longer than any backtick run inside it.
4. WHEN `levelAfter` is 0 THEN the report SHALL say "No spirits detected by automated checks. Now invite a human exorcist: test with a real screen reader." and SHALL NOT say the page is "100% accessible" or "fully accessible".
5. WHEN the export ends THEN the last line SHALL be the honest disclaimer that automated testing finds only some issues and that testing with assistive technology is needed.
6. WHEN the exorcism was cancelled THEN the Markdown SHALL say it was stopped before it finished.
7. WHEN `exportJson` runs THEN it SHALL write the Grimoire with `schema: "possessed-grimoire/1"`.

### Requirement 8: Haunted Hollow acceptance

**User Story:** As a judge, I want the demo store to improve visibly with only the prebaked answers, so that the claim can be checked.

#### Acceptance Criteria

1. WHEN the full exorcism runs on `/haunted-hollow` with every non-local request blocked THEN the number of serious and critical axe nodes SHALL fall by at least 85%, and the Possession Level SHALL end below 25%.
2. WHEN the run finishes THEN more than 10 fixes SHALL come from the prebaked tier, and the Markdown SHALL contain a diff block.
3. WHEN a planted home-page bug has an `expectedFix` and axe detects its rule THEN the Markdown SHALL list it, by `data-hh-id` when it sits on an element, otherwise by rule id.
