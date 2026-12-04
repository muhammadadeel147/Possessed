# Requirements Document

> Written retrospectively on 2026-12-04 from the Stage 9 brief in the master prompt and the code that shipped. The build itself ran from the stage brief and the steering files, not from this document.

## Introduction

The Chrome extension is the main delivery surface of Possessed. It puts the Séance Console in the browser side panel and runs the possession engine (`packages/core`) inside the page being inspected. A developer can feel the barriers on any normal site through six spirit simulations, audit the page with axe-core, exorcise what can be fixed, and export a Grimoire. The console UI is shared with the web demo through `packages/console`. This document describes what the shipped extension (`apps/extension`, version 1.0.0) does.

## Requirements

### Requirement 1: Install as an unpacked MV3 extension with minimal permissions

**User Story:** As a developer evaluating Possessed, I want to load the extension from a zip without a store listing, so that I can try it on my own sites.

#### Acceptance Criteria

1. WHEN `pnpm package:ext` runs THEN the system SHALL build `apps/extension/dist` and write `possessed-extension.zip` at the repository root.
2. WHEN the manifest is read THEN it SHALL declare Manifest V3, the permissions `activeTab`, `scripting`, `storage` and `sidePanel`, no `host_permissions`, and `optional_host_permissions` of `<all_urls>`.
3. WHEN the manifest is read THEN it SHALL declare icons at 16, 32, 48 and 128 px, a side panel at `sidepanel.html`, and the extension-page CSP `script-src 'self'; object-src 'none'; base-uri 'none'`.
4. WHEN the extension is built THEN it SHALL contain no remotely loaded code.
5. WHEN a user follows `docs/INSTALL_EXTENSION.md` THEN they SHALL be able to load the unzipped folder from `chrome://extensions` with Developer mode on.
6. IF the build is run with `--e2e` THEN the system SHALL write `dist-e2e` with localhost host permissions so tests can inject without a toolbar click.

### Requirement 2: Open the console and follow the active tab

**User Story:** As a developer, I want the toolbar button to open the Séance Console for the tab I am looking at, so that I do not configure anything per site.

#### Acceptance Criteria

1. WHEN the user clicks the toolbar action THEN the service worker configuration SHALL open the side panel (`openPanelOnActionClick`).
2. WHEN the panel opens or the active tab or focused window changes THEN the panel SHALL connect to the active tab, injecting `content.js` with `chrome.scripting` only if the content script does not answer a ping.
3. WHEN the tab finishes loading again (reload or navigation) THEN the panel SHALL reconnect, because the old content script is gone.
4. WHILE the panel is connecting THEN it SHALL show a "Lighting the candles…" loading state.
5. IF the tab URL is a Chrome internal page, an extension page, the Chrome Web Store or a non-http URL THEN the panel SHALL show "This page resists the séance" with the reason, and SHALL NOT try to inject.
6. IF the page needs site access THEN the panel SHALL show an "Allow on this site" button that requests the origin permission, and retry after it is granted.
7. IF injection fails for another reason THEN the panel SHALL show an alert with the message and a "Try again" button.

### Requirement 3: Run the possession in the page and bridge it to the panel

**User Story:** As a developer, I want the spirits and fixes to act on the real page while I control them from the panel, so that I see the effect where it happens.

#### Acceptance Criteria

1. WHEN `content.js` is injected THEN it SHALL create at most one `SeanceController` per page, even if injected twice.
2. WHEN the panel connects THEN the content script SHALL answer `state` and `command` requests over a long-lived port using `RpcEndpoint`, and push `state` events on every controller change.
3. WHEN the panel disconnects AND the setting `releaseOnDisconnect` is on (default) THEN the content script SHALL cancel a running exorcism and release every spirit.
4. IF `releaseOnDisconnect` is off THEN spirits SHALL stay active after the panel closes.
5. WHEN a request arrives over the port that is not valid RPC THEN the endpoint SHALL ignore it.
6. IF the port dies while a request is pending THEN the request SHALL reject instead of hanging.

### Requirement 4: Keyboard shortcuts

**User Story:** As a keyboard user, I want shortcuts to possess, enter the Void and start an exorcism, so that I can work without the mouse.

#### Acceptance Criteria

1. WHEN the user presses Alt+Shift+P THEN the system SHALL possess the page with the spirits the audit points to, or release them if any is active.
2. WHEN the user presses Alt+Shift+V THEN the system SHALL enter the Void.
3. WHEN the user presses Alt+Shift+E THEN the system SHALL begin the exorcism.
4. IF the one-time motion and photosensitivity notice has not been accepted THEN a shortcut SHALL open the side panel instead of running the command.
5. IF the page cannot be possessed THEN the shortcut SHALL log a warning and do nothing else.

### Requirement 5: Séance Console: meter and spirits

**User Story:** As a developer, I want to see how haunted the page is and switch each spirit on at a chosen strength, so that I can feel each barrier.

#### Acceptance Criteria

1. WHEN the user presses "Summon audit" THEN the console SHALL show a Possession Level meter (`role="meter"`, 0–100) and "Last audit: N violations across M rules."
2. WHEN the console is first used THEN it SHALL show "Before we begin" and keep every spirit control disabled until the user chooses "Begin the séance" or "Begin in Calm Mode".
3. WHEN the spirit list is shown THEN each card SHALL show the glyph, name, condition, a respectful note, a switch, an intensity slider, a linked-violation count, and an "Auto" badge when the intensity comes from the audit.
4. WHEN the user moves a slider THEN the intensity SHALL become manual and the "Auto" badge SHALL disappear.
5. WHEN The Drain card is shown THEN it SHALL offer protanopia, deuteranopia, tritanopia and achromatopsia.
6. WHEN state changes (level, spirit, fix, error) THEN the console SHALL announce it in a polite live region.
7. IF a command fails THEN the console SHALL show the error in an alert region.
8. The About tab SHALL state that the barrier is the monster, that the simulation is not lived experience, and link to W3C WAI resources.

### Requirement 6: Exorcism and Grimoire in the panel

**User Story:** As a developer, I want to run the fixes, watch them happen, undo them, and export a report, so that I can act on the audit.

#### Acceptance Criteria

1. WHEN the user presses "Begin Exorcism" THEN the console SHALL show a progress bar, Pause/Resume and Cancel, and a live feed of fixes, each with a source badge, rule id, text, and a review badge where needed.
2. WHEN the exorcism finishes THEN the console SHALL show a Grimoire tab with the fix count, and an "Undo all" button that restores the page.
3. WHEN the Grimoire tab is open THEN it SHALL list fixes with expandable before/after diffs and filters for source, impact and needs-review.
4. WHEN the user presses "Copy Markdown", "Download .md" or "Download .json" THEN the console SHALL produce the export from the same Grimoire data.
5. IF clipboard copy fails THEN the console SHALL say so and point to Download.
6. WHEN the pacing setting is cinematic, normal or fast THEN the pauses between fixes SHALL be 700, 350 or 0 ms.

### Requirement 7: Settings and AI tiers

**User Story:** As a privacy-conscious developer, I want to control what leaves my browser, so that page content is never sent without my consent.

#### Acceptance Criteria

1. WHEN the extension is first installed THEN cloud AI SHALL be off and the cloud API address SHALL be empty.
2. WHEN the user turns on cloud AI and sets an http(s) address THEN fixes MAY use the cloud tier, sent through the service worker without cookies.
3. WHEN the user presses "Fetch images for AI descriptions" THEN the panel SHALL request `<all_urls>` from a user gesture, and the service worker SHALL fetch cross-origin images only if it was granted.
4. WHEN on-device AI is downloadable THEN the settings SHALL show its status and a download button with progress.
5. IF the service worker is asked to fetch a non-http(s) URL, an unparseable URL, or a body over 8 MiB THEN it SHALL reply with an error and not fetch (or not return) the data.
6. The settings SHALL persist in `chrome.storage.local` and be validated by `mergeSettings` on read.
7. The settings SHALL offer Calm Mode, pacing, Follow the ritual, Void voice and rate, and release-on-close. They SHALL NOT include a sound toggle (see design.md, Deviations).

### Requirement 8: The extension passes its own audit

**User Story:** As an accessibility advocate, I want the console to meet the standard it checks for, so that the tool is credible.

#### Acceptance Criteria

1. WHEN an axe WCAG 2.x A/AA audit runs on the connected console, the Grimoire tab and the Settings tab THEN it SHALL find 0 serious or critical violations.
2. WHEN the unsupported-page screen is shown THEN the same audit SHALL find 0 serious or critical violations.
3. The console SHALL be keyboard operable with tabs, switches, sliders and buttons that have accessible names.
4. WHEN Playwright loads the unpacked extension and exorcises Haunted Hollow with prebaked answers and heuristics THEN the Possession Level SHALL fall below 25%.
