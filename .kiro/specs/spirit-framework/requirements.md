# Requirements Document

> Written retrospectively on 2026-12-04 from the Stage 2 brief in the master prompt and the code that shipped. The build itself ran from the stage brief and the steering files, not from this document.

## Introduction

The spirit framework is the part of `packages/core` that simulates accessibility barriers on any `Document`. It has a single shadow-DOM host (`<possessed-root>`), a motion policy, a `Spirit` interface, a `SpiritRegistry`, and three spirits: The Fog (low vision), The Drain (colour vision deficiency) and The Tunnel (restricted peripheral vision). It also includes the `createPossession` entry point and a dev playground at `/dev/spirits`.

The spirits simulate the effect of inaccessible design on how a page looks. Each spirit's note states: "This is a rough simulation. It cannot replicate lived experience."

## Requirements

### Requirement 1: One shadow-DOM host

**User Story:** As a developer using Possessed on my own page, I want all Possessed UI in one isolated element, so that it never changes my page's styles or structure.

#### Acceptance Criteria

1. WHEN `getPossessedHost(doc)` is called THEN the system SHALL create one `<possessed-root>` element appended to `doc.documentElement` and attach a closed shadow root to it.
2. WHEN `getPossessedHost(doc)` is called again for the same document THEN the system SHALL return the same `PossessedHost` instance.
3. The host SHALL apply `:host { all: initial; position: fixed; inset: 0; pointer-events: none; z-index: 2147483646 }` inside its shadow root.
4. WHEN `addLayer(id, element)` is called with an existing id THEN the system SHALL remove the old layer before adding the new one.
5. WHEN `removeLayer(id)` is called THEN the system SHALL remove that element from the shadow root and forget it.
6. WHEN `destroy()` is called THEN the system SHALL remove `<possessed-root>` from the document and clear all layers.

### Requirement 2: Motion policy and flash guard

**User Story:** As a user who is sensitive to motion, I want every effect to respect my settings, so that Possessed does not cause discomfort.

#### Acceptance Criteria

1. WHEN `createMotionPolicy(initialCalmMode)` is called THEN the system SHALL read `prefers-reduced-motion: reduce` and keep listening for changes.
2. The policy SHALL expose `reducedMotion`, a writable `calmMode`, and `reduced`, which is true when either is true.
3. WHEN `flashGuard(fn, minIntervalMs)` is called THEN the system SHALL return `{ fire, cancel }` with a default interval of 400 ms.
4. WHEN `fire()` is called sooner than the interval after the last run THEN the system SHALL delay `fn` until the interval has passed, replacing any earlier pending call.
5. WHEN `cancel()` is called THEN the system SHALL drop any pending call.

### Requirement 3: Spirit contract and registry

**User Story:** As a developer extending Possessed, I want one interface for every spirit, so that I can add or control spirits without special cases.

#### Acceptance Criteria

1. The system SHALL define `SpiritId` as `fog | drain | tunnel | scramble | tremor | void`.
2. The system SHALL define a `Spirit` with `id`, `name`, `condition`, `note`, `possess(ctx, intensity)`, `setIntensity(n)`, `exorcise()` and `active`.
3. The system SHALL define a `SpiritContext` with `doc`, `host`, `motion`, an optional `speech` port and an `AbortSignal`.
4. WHEN `SpiritRegistry.possess(id, ctx, intensity)` or `setIntensity` is called for an id that is not registered THEN the system SHALL throw an error naming the id.
5. WHEN `exorcise(id)` is called for an id that is not registered THEN the system SHALL do nothing.
6. WHEN `possess`, `setIntensity` or `exorcise` completes THEN the system SHALL notify every `onChange` listener with `(id, intensity, active)`.
7. WHEN `exorciseAll()` is called THEN the system SHALL exorcise every registered spirit.

### Requirement 4: The Fog

**User Story:** As a designer, I want to see my page with reduced acuity and contrast, so that I understand how it reads for people with low vision.

#### Acceptance Criteria

1. WHEN The Fog possesses a page THEN the system SHALL add one overlay layer with `backdrop-filter` that combines `blur`, `contrast` and `brightness`.
2. WHEN intensity changes THEN the system SHALL set blur to `intensity × 6` px, contrast to `1 − intensity × 0.45` and brightness to `1 − intensity × 0.1`, and store `--i` on the overlay.
3. The system SHALL clamp intensity to the range 0 to 1.
4. WHEN The Fog is exorcised THEN the system SHALL remove its layer.

### Requirement 5: The Drain

**User Story:** As a designer, I want to see my page as people with colour vision deficiency do, so that I can find places where colour alone carries meaning.

#### Acceptance Criteria

1. The system SHALL support the modes `protanopia`, `deuteranopia`, `tritanopia` and `achromatopsia`, selectable with `setMode(mode)`.
2. WHEN The Drain possesses a page THEN the system SHALL inject a hidden SVG with one `feColorMatrix` filter per mode and set `filter: url(#possessed-drain-<mode>)` on `<html>`.
3. WHEN intensity is 0 THEN the matrix SHALL equal the identity matrix. WHEN intensity is 1 THEN it SHALL equal the mode's matrix. Values between SHALL be linear interpolations.
4. WHEN `possess` is called while The Drain is already active THEN the system SHALL keep the filter saved at first possession and not save its own filter.
5. WHEN The Drain is exorcised THEN the system SHALL restore the saved inline filter (or remove the property if there was none) and remove the injected SVG.

### Requirement 6: The Tunnel

**User Story:** As a designer, I want to see the page through a narrowed field of view, so that I notice content that depends on peripheral vision.

#### Acceptance Criteria

1. WHEN The Tunnel possesses a page THEN the system SHALL add an overlay with a radial gradient that is transparent near the pointer and near-black outside it.
2. The clear radius SHALL fall linearly from 45 vmin at intensity 0.1 to 8 vmin at intensity 1.
3. WHILE The Tunnel is active THEN the system SHALL follow `mousemove` and redraw on `requestAnimationFrame`.
4. WHEN The Tunnel is exorcised THEN the system SHALL cancel the pending frame, remove the layer and leave no `mousemove` listener (the listener is tied to the context's `AbortSignal`).

### Requirement 7: Reversibility and entry point

**User Story:** As a user, I want any possession to be undone completely, so that my page is exactly as it was.

#### Acceptance Criteria

1. WHEN `createPossession(doc, options)` is called THEN the system SHALL return an object with `host`, `spirits` (a `SpiritRegistry` with all six spirits registered), `motion`, `events`, `context(signal)`, `audit()`, `ritual()`, `toasts` and `destroy()`.
2. WHEN `destroy()` is called THEN the system SHALL exorcise all spirits, destroy the motion policy and remove the host.
3. WHEN any sequence of `possess`, `setIntensity` and `exorcise` operations is followed by `exorciseAll()` and host destruction THEN the document's `<html>` filter, injected Drain SVG, `<possessed-root>` and body text SHALL match the state before the sequence.

### Requirement 8: Development playground

**User Story:** As the developer, I want a page with a toggle and slider per spirit, so that I can see the spirits working.

#### Acceptance Criteria

1. WHEN the web app runs in development mode THEN `/dev/spirits` SHALL render a control card for each spirit with a toggle and an intensity slider, and a mode picker for The Drain.
2. The route SHALL NOT be registered in production builds.
3. The page SHALL embed Haunted Hollow in an iframe as a test surface.
