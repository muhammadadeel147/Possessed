# Requirements Document

> Written retrospectively on 2026-12-04 from the Stage 5 brief in the master prompt and the code that shipped. The build itself ran from the stage brief and the steering files, not from this document.

## Introduction

This feature measures how many accessibility barriers a page has and turns that into numbers the rest of Possessed uses. `axe-core` finds violations against WCAG 2.2 A/AA. A pure function turns them into a Possession Level from 0 to 100. A second pure function maps them to an intensity for each of the six spirits. A typed event bus announces each result to the UI.

The code lives in `packages/core/src/audit/` (`axe.ts`, `score.ts`, `spirit-coupling.ts`), `packages/core/src/exorcism/events.ts` and the `audit()` function in `packages/core/src/index.ts`. The score is an estimate of what automated checks can see. It never says a page is fully accessible.

## Requirements

### Requirement 1: Run axe and normalise violations

**User Story:** As a developer, I want a single audit call that returns clean, typed violations, so that the UI and fixers do not depend on axe's raw format.

#### Acceptance Criteria

1. WHEN `runAudit(doc, options)` is called THEN the system SHALL run axe-core and resolve with an `AuditResult` holding `violations`, `duration` in milliseconds and the document `url`.
2. WHEN axe reports a rule THEN the system SHALL return a `Violation` with `id`, `impact` (`critical`, `serious`, `moderate` or `minor`), `description`, `helpUrl`, `wcag` criteria such as `"1.4.3"`, and `nodes`.
3. WHEN a rule has no impact value THEN the system SHALL treat it as `minor`.
4. Each violation node SHALL carry `selector`, `html` and `target`, the live `Element` (or `null`).
5. IF axe is asked for element references THEN the system SHALL set `elementRef: true`, so that `target` is filled in.

### Requirement 2: WCAG pass and "lesser hauntings" pass

**User Story:** As an accessibility advocate, I want WCAG failures separated from best-practice advice, so that the score reflects standards and the extras stay visible.

#### Acceptance Criteria

1. WHEN `runAudit` runs THEN the system SHALL run axe with tags `wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa` and `wcag22aa`, and set `lesserHaunting: false` on those violations.
2. WHEN the WCAG pass finishes THEN the system SHALL run a second pass with tag `best-practice` and set `lesserHaunting: true` on those violations.
3. WHILE axe is running THEN the system SHALL NOT start another axe run, because axe forbids concurrent runs. The two passes SHALL run one after the other.
4. The system SHALL exclude `<possessed-root>` from every run.

### Requirement 3: Scoping and cancellation

**User Story:** As a developer, I want to re-audit part of a page and cancel a slow audit, so that checks after a fix stay fast.

#### Acceptance Criteria

1. WHEN `options.scope` is an `Element` THEN the system SHALL audit only that element and its descendants.
2. WHEN `options.signal` is already aborted, or aborts during a run, THEN the system SHALL reject with an `AbortError` `DOMException`.

### Requirement 4: Possession Level

**User Story:** As a user, I want one 0–100 number, so that I can see progress as fixes land.

#### Acceptance Criteria

1. WHEN `possessionLevel(violations)` is called THEN the system SHALL compute `W = Σ weight × min(nodes, 15)` with weights critical 10, serious 6, moderate 3, minor 1, and return `round(100 × (1 − e^(−W/60)))`.
2. The result SHALL always be an integer in [0, 100].
3. IF the input is empty THEN the level SHALL be 0.
4. WHEN a violation is added THEN the level SHALL NOT decrease. WHEN one is removed THEN the level SHALL NOT increase.
5. The level SHALL not depend on the order of the violations.
6. The system SHALL ignore violations with `lesserHaunting: true` when scoring.

### Requirement 5: Score breakdown

**User Story:** As a user, I want to see which kinds of problem drive the level, so that I know where to start.

#### Acceptance Criteria

1. WHEN `breakdown(violations)` is called THEN the system SHALL return `level`, `byImpact` (node counts per impact), `bySpirit` (weighted node sum per spirit with related rules) and `totalViolationNodes`.
2. The system SHALL leave a spirit out of `bySpirit` when no scored violation relates to it.

### Requirement 6: Spirit intensities from the audit

**User Story:** As a user, I want each spirit to be as strong as the barriers behind it, so that the simulation matches the page.

#### Acceptance Criteria

1. WHEN `intensitiesFromAudit(violations)` is called THEN the system SHALL return a value for all six spirit ids (`fog`, `drain`, `tunnel`, `scramble`, `tremor`, `void`).
2. Each value SHALL be within [0, 1].
3. WHEN a spirit has related violations with weighted sum `w` THEN its intensity SHALL be `clamp(0.15 + w / 20, 0, 1)`.
4. IF a spirit has no related violation THEN its intensity SHALL be 0 (banished).
5. The rule mapping SHALL follow `.kiro/steering/spirits.md`, with prefix matching for `landmark-` and `aria-`. `spiritsForRule(ruleId)` SHALL list the spirits a rule feeds.
6. The system SHALL ignore `lesserHaunting` violations.

### Requirement 7: Event bus and Possession audit

**User Story:** As a UI developer, I want typed events for the audit lifecycle, so that the meter and spirits update without polling.

#### Acceptance Criteria

1. The system SHALL provide `EventBus` with `on(type, listener)` returning an unsubscribe function, `emit(type, event)` and `clear()`.
2. The event map SHALL include `audit:start`, `audit:done`, `level:change`, `spirit:intensity` and `spirit:banished`, plus the exorcism events `exorcism:start`, `fix:start`, `fix:done`, `fix:failed`, `exorcism:progress` and `exorcism:done`.
3. IF a listener throws THEN the system SHALL log the error and continue to the other listeners.
4. WHEN `possession.audit()` runs THEN the system SHALL emit `audit:start`, run the audit, emit `audit:done`, emit `level:change` only if the level differs from the last one, then emit `spirit:intensity` or `spirit:banished` for each of the six spirits, and resolve with the level.
5. WHEN a re-audit during an exorcism shows a related rule has no violations left THEN the system SHALL emit `spirit:banished` and fade that spirit out over 600 ms (instantly under reduced motion or calm mode).
