# Implementation Plan

- [x] 1. Build the reading order
  - `packages/core/src/spirits/void/a11y-tree.ts`: `VirtualNode`, `buildReadingOrder`, hidden-content checks, host skip, image filename fallback, list counts, 300-character text splitting.
  - Names come from `computeAccessibleName`; roles from a local `getRole`.
  - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 1.7, 1.8_

- [x] 2. Write the announcer
  - `packages/core/src/spirits/void/announcer.ts`: `announce(node)` for button, link, heading, image, control, landmark, list and text.
  - Formats copied from `.kiro/steering/spirits.md`.
  - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5, 2.6, 2.7_

- [x] 3. Add the speech port
  - `packages/core/src/host/speech-port.ts`: `SpeechPort`, `BrowserSpeech` (cancel before speak, rate 1.15, pitch 0.9, voice choice, `voiceschanged`), `FakeSpeech`.
  - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.5_

- [x] 4. Build the navigator
  - `packages/core/src/spirits/void/navigator.ts`: arrow keys, Tab, H/B/K, Enter, Space, A (250 ms autoplay), Esc.
  - `setNodes` and `indexOf` support re-reading after a fix.
  - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.7, 3.8_

- [x] 5. Build the Void spirit
  - `packages/core/src/spirits/void/void.ts`: overlay layer, caption with 600 ms fade, HUD with unnamed counter and key hints, onboarding line, intensity styling, `reread`, `onExit`, `exorcise`.
  - _Requirements: 5.1, 5.2, 5.3, 5.4, 5.5, 6.1, 6.2, 6.3, 6.4, 7.1, 7.2_

- [x] 6. Unit tests for tree and announcer
  - `packages/core/src/spirits/void/a11y-tree.test.ts`: reading-order and announcer cases on fixture HTML.
  - _Requirements: 1.1, 1.2, 1.4, 1.5, 1.6, 1.8, 2.1, 2.2, 2.3, 2.4, 2.5, 2.6_

- [x] 7. Navigator tests with FakeSpeech
  - `packages/core/src/spirits/void/navigator.test.ts`: ArrowDown sequence, H, Esc, Enter on a button.
  - _Requirements: 3.2, 3.4, 3.5, 3.8, 4.5_

- [x] 8. Reversibility property test includes the Void
  - `packages/core/src/spirits/reversibility.prop.test.ts` registers `Void` with the other spirits.
  - _Requirements: 7.1, 7.3_

- [x] 9. Add the Void to the `/dev/spirits` playground
  - `apps/web/src/dev/SpiritsPlayground.tsx`: Void toggle, intensity, "▶ Autoplay (A)" button.
  - _Requirements: 3.7_

- [ ] 10. Playwright check of unnamed elements on Haunted Hollow (not done)
  - The brief asked for at least 10 unnamed interactive elements from `buildReadingOrder` on the home page. No e2e spec does this.
  - _Requirements: 1.6_

- [ ] 11. Disable own speech when a real screen reader is in use (not done)
  - A user setting was in the brief. Nothing in `void.ts` or the settings store reads it.
  - _Requirements: 4.2_

- [ ] 12. Href-filename fallback for unnamed links (not done)
  - Optional in the steering file. An unnamed link announces "link".
  - _Requirements: 2.7_

- [ ] 13. Navigator test for Enter on a link (not done)
  - The existing test covers a button only.
  - _Requirements: 3.5_
