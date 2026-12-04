# Requirements Document

> Written retrospectively on 2026-12-04 from the Stage 10 brief in the master prompt and the code that shipped. The build itself ran from the stage brief and the steering files, not from this document.

## Introduction

The web app (`apps/web`) is the public face of Possessed and the first thing a judge opens. It has a landing page, a no-install Séance demo that possesses the Haunted Hollow demo store inside an iframe, a read-only sample Grimoire, and a possession-only bookmarklet. It is deployed to Vercel as a Vite single-page app with a serverless `/api` function. This document describes what the shipped code does.

## Requirements

### Requirement 1: Landing hero lets people hear a page without labels

**User Story:** As a first-time visitor, I want to hear what a screen reader says on an unlabelled product card, so that I understand the problem before I read about it.

#### Acceptance Criteria

1. WHEN the landing page loads THEN the hero SHALL show a black panel with one line of caption text and a "Hear what a screen reader hears" button.
2. WHILE the button has not been pressed THEN the page SHALL NOT start any speech or sound.
3. WHEN the user presses the button THEN the hero SHALL speak and caption the four elements of the Haunted Hollow card ("button", "button", "IMG_9154.jpg, image", "link") in turn.
4. WHEN the reading ends or the user presses "Stop" THEN the hero SHALL reveal the product card and fade in the tagline "Your website is haunted by the barriers you built."
5. WHEN the tagline is shown THEN the hero SHALL offer "Hear it after the exorcism", which reads the four cleansed labels.
6. The captions SHALL also be exposed in a polite live region for people who cannot hear the voice.
7. WHILE `prefers-reduced-motion` is set THEN the fades SHALL not animate.

### Requirement 2: Landing page content and calls to action

**User Story:** As a judge, I want a clear explanation and obvious next steps, so that I can try the product in under a minute.

#### Acceptance Criteria

1. The landing page SHALL link "Possess the demo store" to `/seance?tour`, "Get the extension" to the latest GitHub Release, and "View on GitHub" to the repository.
2. The page SHALL contain sections for the six spirits, the Exorcism (audit, fix, Grimoire), AI tiers, the bookmarklet, Built with Kiro, and an ethics statement, followed by a footer.
3. WHEN the Exorcism section is shown THEN it SHALL include a real Grimoire entry recorded from an exorcism of Haunted Hollow, with a diff and a link to `/grimoire/demo`.
4. WHEN the AI section is shown THEN it SHALL describe the on-device, cloud and heuristic tiers with source badges, and the prebaked answers for the demo store.
5. The footer SHALL show the MIT licence and link to W3C WAI resources and the sample Grimoire.
6. The ethics text SHALL state that the barrier is the monster, that simulations are rough, and that a 0% level does not mean a page is accessible.
7. The page SHALL provide a skip link, labelled landmarks, and "(opens in a new tab)" text on external links.

### Requirement 3: Spirit cards with live previews

**User Story:** As a visitor, I want to feel each spirit on a small sample, so that I can see what it does before installing anything.

#### Acceptance Criteria

1. WHEN the spirits section is shown THEN it SHALL list six cards (Fog, Drain, Tunnel, Scramble, Tremor, Void) with glyph, condition, the barrier it feeds on, and a respectful condition note.
2. WHEN a card is hovered, focused or its Preview button is pressed THEN the card SHALL show a live preview of the effect on a sample snippet.
3. WHILE `prefers-reduced-motion` is set THEN previews SHALL be static.
4. Each note SHALL end with the statement that the simulation is rough and cannot replicate lived experience.

### Requirement 4: In-browser Séance on Haunted Hollow

**User Story:** As a judge with no extension installed, I want to possess the demo store in my browser, so that I see the whole product at once.

#### Acceptance Criteria

1. WHEN `/seance` loads THEN it SHALL show Haunted Hollow in a same-origin iframe beside the shared `SeanceConsole` from `packages/console`.
2. WHEN the iframe document loads THEN a `SeanceController` created inside the iframe SHALL attach itself to the parent's console through a same-origin host object, so that axe audits the store and not the parent.
3. WHILE no controller is attached THEN the console SHALL show its connecting state.
4. IF the iframe navigates away from `/haunted-hollow` THEN the console SHALL show an error with a "Try again" button that reloads the frame.
5. WHEN the controller builds AI tiers THEN it SHALL order them prebaked, on-device (if the browser exposes `LanguageModel`), then cloud only when the cloud setting is on.
6. WHEN settings are first read THEN cloud AI SHALL be on with endpoint `/api`, and the settings SHALL persist in `localStorage` (validated on read).
7. WHEN the page unloads THEN the controller SHALL be destroyed and detached.

### Requirement 5: Ritual tour

**User Story:** As a judge, I want a guided tour I can finish by pressing Next, so that I see the key moments in about two minutes.

#### Acceptance Criteria

1. WHEN `/seance?tour` loads or the user presses "Start the ritual tour" THEN the tour SHALL show an intro with the motion notice and "Begin the tour" / "Begin in Calm Mode".
2. WHEN the tour runs THEN it SHALL have five steps in order: Fog, Drain, Tremor, Void, Exorcise.
3. WHEN a step starts THEN the previous spirits SHALL be released and the step's action performed (a spirit switched on, or the exorcism started).
4. WHEN a step starts THEN a coach mark SHALL point at the console element for that step, and keyboard focus SHALL move to the step heading, except in the Void, where focus moves into the store.
5. WHEN the exorcism step finishes THEN the tour SHALL show "The ritual is complete" and state the final level without claiming the store is fully accessible.
6. IF a step's command fails THEN the tour SHALL show the error in an alert.

### Requirement 6: Sample Grimoire page

**User Story:** As a visitor, I want to read a real Grimoire in the browser, so that I can judge the report before using the tool.

#### Acceptance Criteria

1. WHEN `/grimoire/demo` loads THEN it SHALL fetch `/grimoire/demo.json` (recorded from a real exorcism by `scripts/capture-demo-grimoire.ts`) and render each fix with impact, rule, selector, source badge, needs-review flag and an expandable before/after diff.
2. The page SHALL offer Markdown and JSON downloads built with the same `exportMarkdown` and `exportJson` as the extension.
3. IF the id is not `demo` THEN the page SHALL show a "missing" state linking to the demo.
4. IF the file fails to load THEN the page SHALL show an error state.

### Requirement 7: Bookmarklet

**User Story:** As a developer on a locked-down machine, I want a bookmark that possesses any page, so that I can try the spirits without installing an extension.

#### Acceptance Criteria

1. WHEN `public/bookmarklet.js` runs on a page THEN it SHALL show a panel inside the `<possessed-root>` shadow host with the safety notice, a Possession Level meter, six spirit toggles and "Release all".
2. The bookmarklet SHALL NOT include AI or an exorcism, and the panel SHALL point to the extension for fixes.
3. WHEN the bookmarklet runs a second time THEN it SHALL toggle the panel off, releasing every spirit.
4. WHEN the landing page shows the bookmarklet THEN it SHALL offer a draggable link and a "Copy bookmarklet code" button as a keyboard alternative, and state that strict CSP sites may block it.
5. IF the script is blocked by CSP THEN the bookmarklet code SHALL alert the user and name the extension as the alternative.

### Requirement 8: Share metadata, deploy and performance

**User Story:** As the project owner, I want a fast, shareable, deployed site, so that judges can open it from a link.

#### Acceptance Criteria

1. The page SHALL set title, description, canonical URL, Open Graph and Twitter card tags, with an absolute `og:image` built from `SITE_URL` or the Vercel production domain.
2. The Open Graph image `public/og.png` (1200×630) SHALL be rendered by `pnpm og` and committed.
3. WHEN a client route such as `/seance` is requested directly THEN `vercel.json` SHALL serve `index.html`, while `/api/*` routes go to the function.
4. WHEN the landing page loads THEN non-landing routes SHALL be lazy-loaded and axe-core SHALL load on demand.
5. WHEN the self-exorcism e2e tests run THEN axe SHALL find 0 serious or critical violations on `/`, the `/seance` console (iframe excluded) and `/grimoire/demo`.
6. The deployed public URL SHALL be checked in a fresh incognito window. This check has not been done yet (see tasks.md).
