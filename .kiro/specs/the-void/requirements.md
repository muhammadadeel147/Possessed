# Requirements Document

> Written retrospectively on 2026-12-04 from the Stage 4 brief in the master prompt and the code that shipped. The build itself ran from the stage brief and the steering files, not from this document.

## Introduction

The Void is the spirit that simulates navigating a page by listening only, as screen reader users do. It covers the viewport with a dark overlay, builds a linear reading order from the DOM, speaks each item in screen-reader style, and shows the same text as a caption so sighted observers and deaf viewers can follow. It personifies missing labels and alt text, not the people who rely on screen readers.

The code lives in `packages/core/src/spirits/void/` (`a11y-tree.ts`, `announcer.ts`, `navigator.ts`, `void.ts`) and `packages/core/src/host/speech-port.ts`. The announcement formats follow the "The Void" section of `.kiro/steering/spirits.md`.

## Requirements

### Requirement 1: Reading order from the DOM

**User Story:** As a developer, I want the page turned into the list a screen reader would walk, so that I hear what a screen reader user hears.

#### Acceptance Criteria

1. WHEN `buildReadingOrder(doc)` is called THEN the system SHALL return `VirtualNode[]` in document order, each with `el`, `role`, `name`, `kind`, `focusable`, `unnamed`, and `level` or `state` where they apply.
2. WHEN an element has the `hidden` attribute, `aria-hidden="true"`, `display: none` or `visibility: hidden`, or has such an ancestor, THEN the system SHALL omit it and its descendants.
3. WHEN the walker meets the `<possessed-root>` host THEN the system SHALL skip it.
4. WHEN an `<img>` has no `alt` attribute THEN the system SHALL name it with the decoded `src` filename, query string removed, and mark it `unnamed`.
5. WHEN an `<img>` has `alt=""` THEN the system SHALL emit no node for it.
6. WHEN a link, button or form control has no accessible name THEN the system SHALL mark the node `unnamed`.
7. WHEN a block element (`P`, `DIV`, `ARTICLE`, `SECTION`, `TD`, `TH`, `BLOCKQUOTE`, `FIGCAPTION`, `CAPTION`) has direct text longer than 300 characters THEN the system SHALL split it into text nodes of at most 300 characters at sentence boundaries.
8. WHEN a `<ul>` or `<ol>` is found THEN the system SHALL emit a list node whose name is `list, N items` (`item` for one).

### Requirement 2: Screen-reader announcements

**User Story:** As a developer, I want each item spoken in the format common screen readers use, so that missing names are audible.

#### Acceptance Criteria

1. WHEN `announce(node)` receives a named button THEN the system SHALL return `"<name>, button"` (for example "Add to cart, button").
2. WHEN the button has no name THEN the system SHALL return `"button"` and `unnamed` SHALL be true.
3. WHEN the node is an image THEN the system SHALL return `"<name>, image"` (for example "IMG_4821.jpg, image"), or `"image"` if the name is empty.
4. WHEN the node is a heading THEN the system SHALL return `"<name>, heading level N"`.
5. WHEN the node is a form control THEN the system SHALL return `"<label or 'edit text'>, <role label>"` and append `", required"` when the control is required.
6. WHEN the node is a `navigation`, `main`, `banner`, `contentinfo`, `complementary`, `search` or `form` landmark THEN the system SHALL return `"<role name> landmark"` (for example "navigation landmark").
7. WHEN the node is an unnamed link THEN the system SHALL return `"link"`.

### Requirement 3: Virtual cursor and key bindings

**User Story:** As a keyboard user, I want screen-reader-style keys, so that I can explore the page without a mouse.

#### Acceptance Criteria

1. WHILE the navigator is attached THEN the system SHALL listen for `keydown` on the document in the capture phase and call `preventDefault` and `stopPropagation` on handled keys.
2. WHEN ArrowDown or ArrowUp is pressed THEN the system SHALL move to the next or previous item, clamped to the list ends, and speak it.
3. WHEN Tab or Shift+Tab is pressed THEN the system SHALL move to the next or previous node with `focusable` true.
4. WHEN H, B or K is pressed THEN the system SHALL move to the next heading, button or link after the current position.
5. WHEN Enter is pressed on a link or button node THEN the system SHALL call `click()` on the real element.
6. WHEN Space is pressed THEN the system SHALL toggle a paused state in which new announcements are not spoken.
7. WHEN A is pressed THEN the system SHALL start autoplay from the top, one item every 250 ms, or stop it if running. Autoplay ends by itself after the last item.
8. WHEN Escape is pressed THEN the system SHALL emit an `exit` event, and the Void SHALL exorcise itself and notify `onExit` listeners.

### Requirement 4: Speech port

**User Story:** As a maintainer, I want speech behind an interface, so that tests can record what would be spoken.

#### Acceptance Criteria

1. The system SHALL define `SpeechPort { speak(text); cancel() }` in `packages/core/src/host/speech-port.ts`.
2. WHEN `BrowserSpeech.speak` is called THEN the system SHALL cancel any current utterance first, then speak at rate 1.15 (configurable) and pitch 0.9.
3. WHEN voices load asynchronously THEN `BrowserSpeech` SHALL refresh its list on `voiceschanged` and prefer a named voice, then a local English voice, then any English voice.
4. IF `speechSynthesis` is unavailable THEN `BrowserSpeech` SHALL do nothing and not throw.
5. The system SHALL provide `FakeSpeech`, which records spoken text in `utterances`.

### Requirement 5: Overlay, captions and HUD

**User Story:** As a viewer of the demo, I want a dark overlay with readable captions, so that I can follow what is announced.

#### Acceptance Criteria

1. WHEN the Void possesses a document THEN the system SHALL add a fixed, full-viewport layer `possessed-void` to the shadow host with `pointer-events: auto`, so the mouse cannot reach the page.
2. WHEN an item is announced THEN the system SHALL show its text in a centred caption (max-width 40ch, bone-coloured text) and update the HUD.
3. WHILE reduced motion is off THEN the caption SHALL fade with a 600 ms opacity transition. WHILE reduced motion is on THEN it SHALL change with no transition.
4. The overlay, caption and HUD SHALL carry `aria-hidden="true"`.
5. The HUD SHALL show "Unnamed elements heard: N", a row of key hints, and "Press Esc to leave the Void".

### Requirement 6: Intensity and onboarding

**User Story:** As a first-time user, I want a short explanation and an adjustable darkness, so that I understand what I am hearing.

#### Acceptance Criteria

1. WHEN intensity is below 0.5 THEN the overlay SHALL be dark but translucent (alpha 0.88 + 0.1 × intensity) with a backdrop blur of up to 2 px and brightness 0.05.
2. WHEN intensity is 0.5 or higher THEN the overlay SHALL be near-opaque (alpha 0.98) with no backdrop filter.
3. WHEN the Void is first possessed THEN the system SHALL show and speak "Screen reader users navigate by listening. When a page has no labels, this is all they get.", then move to the first item after 2 seconds.
4. WHEN the Void is possessed again on the same instance THEN the system SHALL skip the onboarding line and move to the first item at once.

### Requirement 7: Exit, reversibility and re-reading fixes

**User Story:** As a developer, I want the Void to leave nothing behind and to reflect fixes, so that I can hear a name appear after a repair.

#### Acceptance Criteria

1. WHEN `exorcise()` runs, or the possession `AbortSignal` aborts, THEN the system SHALL stop autoplay, cancel speech, remove the layer and remove the key listener.
2. WHEN `reread(el)` is called while active THEN the system SHALL rebuild the reading order, keep the cursor position, and announce the item for `el` if found.
3. IF a random sequence of possess, intensity and exorcise operations runs THEN the document state after `exorciseAll()` SHALL equal the state before.
