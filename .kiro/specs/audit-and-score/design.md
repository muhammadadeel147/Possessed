# Design Document

## Overview

The audit has three layers. `runAudit` wraps axe-core and returns normalised `Violation`s. Two pure functions, `possessionLevel` and `intensitiesFromAudit`, turn violations into numbers. `Possession.audit()` ties them to an `EventBus` so the Séance Console and playground react to results. Pure functions are separate from axe so they can be property-tested without a DOM.

## Architecture

```
runAudit(doc, {scope?, signal?})      audit/axe.ts
   pass 1: wcag2a, wcag2aa, wcag21a, wcag21aa, wcag22aa   → lesserHaunting: false
   pass 2: best-practice (after pass 1 ends)              → lesserHaunting: true
        │
        ▼  Violation[]
possessionLevel()  breakdown()         audit/score.ts      (pure)
intensitiesFromAudit()  spiritsForRule()   audit/spirit-coupling.ts (pure)
        │
        ▼
Possession.audit()  (index.ts) ──► EventBus (exorcism/events.ts)
Exorcism.reaudit()  (exorcism/orchestrator.ts) weakens active spirits
```

axe-core allows one run at a time, and an `axe.run` call without an element scans the document axe was loaded in. For that reason the two passes are awaited in sequence, and the controller runs inside the audited document (see `docs/KIRO_USAGE.md`, Stage 10).

## Components and Interfaces

`audit/axe.ts`
```ts
export interface ViolationNode { selector: string; html: string; target: Element | null }
export interface Violation {
  id: string; impact: 'critical'|'serious'|'moderate'|'minor';
  description: string; helpUrl: string; wcag: string[];
  nodes: ViolationNode[]; lesserHaunting: boolean;
}
export interface AuditResult { violations: Violation[]; duration: number; url: string }
export interface AuditOptions { scope?: Element; signal?: AbortSignal }
export function runAudit(doc: Document, options?: AuditOptions): Promise<AuditResult>;
```
Context is `{ include: [scope], exclude: [['possessed-root']] }` when scoped, else `{ exclude: [['possessed-root']] }`. WCAG tags such as `wcag143` become `"1.4.3"`.

`audit/score.ts`
```ts
export function possessionLevel(violations: Violation[]): number;
export interface ScoreBreakdown { level; byImpact: ImpactBreakdown; bySpirit: Partial<Record<SpiritId, number>>; totalViolationNodes }
export function breakdown(violations: Violation[]): ScoreBreakdown;
```

`audit/spirit-coupling.ts`
```ts
export function intensitiesFromAudit(violations: Violation[]): Record<SpiritId, number>;
export function spiritsForRule(ruleId: string): SpiritId[];
```

`exorcism/events.ts`: `EventBus` with `on`, `emit`, `clear`, the `EventMap` type, and one interface per event (`AuditStartEvent`, `AuditDoneEvent`, `LevelChangeEvent { level; prev }`, `SpiritIntensityEvent { id; intensity }`, `SpiritBanishedEvent { id }`, and the six exorcism events).

`index.ts`: `Possession.audit(): Promise<number>` and `Possession.lastAudit`.

## Data Models

- Weights: critical 10, serious 6, moderate 3, minor 1. Score caps each rule at 15 nodes. Coupling does not cap nodes, so one rule with many nodes pushes its spirit to 1 quickly.
- Spirit rules (prefix match): fog and drain `color-contrast`, `color-contrast-enhanced`, `link-in-text-block`; tunnel `region`, `landmark-`, `bypass`, `skip-link`; scramble `html-has-lang`, `valid-lang`, `meta-viewport`; tremor `target-size`, `scrollable-region-focusable`; void `image-alt`, `button-name`, `link-name`, `label`, `input-button-name`, `aria-`, `frame-title`.
- The rule table exists twice, in `spirit-coupling.ts` and in `score.ts` (`getSpiritRuleMap`, commented "kept in sync"). Both must change together.

## Error Handling

- An aborted signal rejects with `DOMException('Aborted', 'AbortError')` before and during a run. The axe run itself is not stopped, only its promise.
- An axe error rejects `runAudit`; callers decide what to show.
- `EventBus.emit` wraps each listener in try/catch and logs with `console.error`, so one broken UI listener cannot stop an audit or exorcism.
- `possessionLevel` clamps its result to [0, 100] as a last guard.

## Testing Strategy

- `packages/core/src/audit/score.prop.test.ts` (fast-check, 300–500 runs each): level always in [0, 100]; empty input gives 0; adding a violation never lowers the level; removing one never raises it; shuffling the input leaves the level unchanged. Unit checks: many critical violations give a high level; `lesserHaunting` violations add nothing.
- `packages/core/src/audit/spirit-coupling.prop.test.ts`: all values in [0, 1]; exactly six keys; a spirit without matching violations is exactly 0. Unit checks: `color-contrast` activates fog and drain.
- `packages/core/src/exorcism/orchestrator.test.ts`: the event types emitted during a ritual, including intensity and banished events.
- `tests/e2e/haunted-hollow.test.ts`: axe on Haunted Hollow home finds at least 35 violation nodes across all planted rules.
- `tests/e2e/exorcism.test.ts`: the Possession Level before the ritual is above 50 and below 25 afterwards. The build log in `docs/KIRO_USAGE.md` records 99% to 0%.

## Deviations from the brief

- **Auto mode not wired.** `PossessionOptions.autoAudit` is declared in `packages/core/src/index.ts` but never read. `audit()` only emits `spirit:intensity` and `spirit:banished`. It does not call `setIntensity` on spirits. The Séance console and ritual apply and weaken intensities on their own.
- **No 600 ms intensity tween.** The brief asked for a smooth 600 ms transition when re-audits change intensities. Only banishing a spirit fades over 600 ms (`exorcism/banish.ts`). Other intensity changes apply at once.
- **Scramble coupling.** `spirits.md` adds "overall score × 0.5" to the scramble intensity. `intensitiesFromAudit` takes only violations and does not include it.
- **Spirit weighting.** Coupling counts every node. The brief's node cap of 15 is applied in the score only.
- **Extra field.** `Violation.lesserHaunting` was added to carry the best-practice split. The brief's shape had no such field.
- **Playwright thresholds.** The brief asked for "Haunted Hollow ≥ 70%" and "clean fixture 0–5%". There is no dedicated e2e test for either. The first is covered loosely by `exorcism.test.ts` (> 50). The clean-fixture check was not written.
- **No unit test for `runAudit`.** `axe.ts` has no test file. Its behaviour is exercised through the e2e specs.
- **Events.** The bus has six more events than the five in the brief, added later for the exorcism ritual.
