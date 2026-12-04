# Requirements Document

> Written retrospectively on 2026-12-04 from the Stage 3 brief in the master prompt and the code that shipped. The build itself ran from the stage brief and the steering files, not from this document.

## Introduction

This spec covers two spirits and a notice in `packages/core`:

- **The Scramble** simulates letter instability, as some people with dyslexia describe it. It rewrites interior letters of words on the page and restores them on exorcise.
- **The Tremor** simulates motor tremor. It hides the real cursor, draws a shaking cursor, and sends clicks to the point a shaken pointer would hit. A tiny button is easy to miss.
- **SafetyNotice** is a one-time dialog about motion and shaking, with a Calm Mode choice.

The spirits personify inaccessible design (dense small text, 12-pixel buttons). Each spirit's note states: "This is a rough simulation. It cannot replicate lived experience."

## Requirements

### Requirement 1: Pure word scrambling

**User Story:** As a developer, I want a pure scrambling function with firm guarantees, so that the page stays readable enough to compare and is easy to test.

#### Acceptance Criteria

1. WHEN `scrambleWord(word, rng, intensity)` is called with a word shorter than 4 characters THEN the system SHALL return the word unchanged.
2. WHEN the word has 4 or more characters THEN the system SHALL keep its length and its first and last letters.
3. WHEN the word is scrambled THEN the system SHALL either swap two interior letters or, if an interior letter has a mirror partner (b↔d, p↔q, m↔w, n↔u), replace one such letter with its partner.
4. WHEN a letter is replaced or moved THEN the system SHALL keep the case pattern of the original word.
5. WHEN `scrambleText(text, rng, intensity)` is called THEN the system SHALL change only letter runs (`a-z`, `A-Z`, `À-ÿ`) and leave whitespace, punctuation and digits as they were.
6. WHEN the same seed is passed to `lcgRng(seed)` THEN the system SHALL produce the same sequence of numbers.

### Requirement 2: The Scramble spirit

**User Story:** As a designer, I want the text on my page to become unstable, so that I can see how dense text reads when letters move.

#### Acceptance Criteria

1. WHEN The Scramble possesses a document THEN the system SHALL walk the text nodes under `<body>`, record each node's original text, and scramble words with a probability of `intensity × 0.35` per word.
2. The system SHALL skip text inside `SCRIPT`, `STYLE`, `NOSCRIPT`, `TEXTAREA`, `INPUT`, `CODE`, `PRE`, `SELECT`, `OPTION` and content-editable elements, and SHALL skip whitespace-only nodes.
3. The system SHALL record at most 20,000 text nodes.
4. WHILE motion is not reduced (neither `prefers-reduced-motion` nor Calm Mode) THEN the system SHALL re-scramble from the recorded originals on a timer of 400 ms, guarded by `flashGuard(…, 400)`, which is at most 2.5 updates per second.
5. WHEN motion is reduced THEN the system SHALL scramble once, start no timer and start no observer.
6. WHILE the timer is running THEN a `MutationObserver` (`childList`, `subtree`) SHALL record text nodes added to the page so the next tick includes them.
7. WHEN The Scramble is exorcised THEN the system SHALL stop the timer, disconnect the observer, write every recorded original back to its connected node and clear its records.

### Requirement 3: Tremor offset function

**User Story:** As a developer, I want the shaking to come from a pure function, so that its bounds can be tested.

#### Acceptance Criteria

1. WHEN `tremorOffset(t, intensity, seed)` is called THEN the system SHALL return `[dx, dy]` computed from three sine waves per axis at 4.1, 5.7 and 6.3 Hz with phases derived from `seed`.
2. WHEN `tremorMaxAmplitude(intensity)` is called THEN the system SHALL return 2 px at intensity 0.1, 28 px at intensity 1, linear between, and treat any intensity below 0.1 as 0.1.
3. The magnitude of `tremorOffset` SHALL NOT exceed `tremorMaxAmplitude(intensity)`.
4. WHEN intensity rises THEN `tremorMaxAmplitude` SHALL NOT fall.

### Requirement 4: Shaken cursor and pointer interception

**User Story:** As a designer, I want to feel how a shaking pointer misses small targets, so that I can see why target size matters.

#### Acceptance Criteria

1. WHEN The Tremor possesses a document THEN the system SHALL hide the real cursor with `cursor: none !important`, using an adopted stylesheet when available and a `<style data-possessed-tremor>` element otherwise.
2. WHEN The Tremor possesses a document THEN the system SHALL add a fake SVG arrow cursor (bone fill, ectoplasm glow) to the host layer `possessed-tremor-cursor` and move it each animation frame to the real pointer plus `tremorOffset`.
3. WHILE The Tremor is active THEN the system SHALL intercept `pointerdown`, `mousedown`, `mouseup` and `click` in the capture phase on the document, stop them and prevent their default action.
4. WHEN a `click` is intercepted THEN the system SHALL find the page element under the shaken point (ignoring the possessed host) and dispatch one synthetic `click` on it. Synthetic events SHALL be recorded in a `WeakSet` and passed through, so they do not recurse.
5. The system SHALL NOT listen to or change keyboard events.

### Requirement 5: Misses

**User Story:** As a designer, I want to be told when a click lands somewhere other than where the pointer was, so that I can count how often a target is missed.

#### Acceptance Criteria

1. WHEN the element under the shaken point differs from the element under the real pointer THEN the system SHALL increment `missCount`, call every `onMiss` callback with `{ intended, hit }` and show a short red puff at the hit point.
2. WHEN The Tremor is possessed again THEN the system SHALL reset `missCount` to 0.

### Requirement 6: One-time safety notice

**User Story:** As a user, I want a warning about motion before the first possession, so that I can choose Calm Mode.

#### Acceptance Criteria

1. WHEN `SafetyNotice.show(doc, { onChoice })` is called and the notice has not been seen THEN the system SHALL open a modal `<dialog>` (role `alertdialog`) with the text "Possessed simulates visual and motor effects including blur, motion and shaking. Nothing flashes, but you can turn on Calm Mode to remove motion." and the buttons "Begin the séance" and "Begin in Calm Mode".
2. WHEN the user chooses a button THEN the system SHALL store the choice through the injected `StoragePort` (an in-memory store by default), close the dialog and call `onChoice('normal')` or `onChoice('calm')`.
3. WHEN the user presses Escape THEN the system SHALL treat it as the Calm Mode choice.
4. WHILE the dialog is open THEN Tab and Shift+Tab SHALL wrap between the first and last focusable controls, and the primary button SHALL receive focus on open.
5. WHEN the notice has already been seen THEN `show` SHALL call `onChoice('normal')` at once without opening a dialog.

### Requirement 7: Reversibility and playground coverage

**User Story:** As a user, I want these spirits to leave the page exactly as it was, so that I can trust the tool on my own site.

#### Acceptance Criteria

1. WHEN random `possess`, `setIntensity` and `exorcise` sequences that include `scramble` and `tremor` are followed by `exorciseAll()`, host destruction and aborting the context signal THEN body text, `<html>` filter and host presence SHALL match the state before.
2. WHEN `/dev/spirits` is open in development THEN it SHALL show a toggle and intensity slider for The Scramble and The Tremor.
