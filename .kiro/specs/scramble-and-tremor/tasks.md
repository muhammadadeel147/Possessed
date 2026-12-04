# Implementation Plan

- [x] 1. Write the pure scrambling functions
  - `packages/core/src/spirits/scramble-core.ts`: `lcgRng`, `scrambleWord`, `tokenise`, `scrambleText`
  - Swap or mirror (b↔d, p↔q, m↔w, n↔u), first and last letters kept, case pattern kept, words under 4 letters untouched
  - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 1.6_

- [x] 2. Implement The Scramble spirit
  - `spirits/scramble.ts`: text walker with skip list and 20,000-node cap, originals map, 400 ms timer through `flashGuard`, static mode under reduced motion, `MutationObserver`, exact restore on exorcise
  - Tested in `spirits/scramble.test.ts`
  - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5, 2.6, 2.7_

- [x] 3. Write the scramble property tests
  - `spirits/scramble.prop.test.ts`: length, boundary letters, short words unchanged, non-word tokens preserved, word lengths preserved (300 to 500 runs each)
  - _Requirements: 1.1, 1.2, 1.5_

- [x] 4. Implement `tremorOffset` and the amplitude curve
  - `spirits/tremor.ts`: `tremorOffset`, `tremorMaxAmplitude` (2 px at 0.1, 28 px at 1)
  - _Requirements: 3.1, 3.2_

- [x] 5. Write the tremor property tests
  - `spirits/tremor.prop.test.ts`: magnitude bound (1,000 runs) and monotonic amplitude (500 runs)
  - _Requirements: 3.3, 3.4_

- [x] 6. Implement The Tremor spirit
  - `spirits/tremor.ts`: cursor hiding, fake SVG cursor, capture-phase interception, synthetic click with `WeakSet` guard, `onMiss` and `missCount`, miss puff
  - Tested in `spirits/tremor.test.ts` (layer lifecycle, style cleanup, keyboard left alone, miss count starts at 0)
  - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.5, 5.1, 5.2_

- [x] 7. Implement the safety notice
  - `host/safety-notice.ts`: `SafetyNotice`, `StoragePort`, `MemoryStorage`, focus wrap, Escape as Calm Mode
  - _Requirements: 6.1, 6.2, 6.3, 6.4, 6.5_

- [x] 8. Extend the reversibility property test
  - `spirits/reversibility.prop.test.ts` registers `Scramble`, `Tremor` (and `Void`) in the random operation sequences
  - _Requirements: 7.1_

- [x] 9. Add both spirits to `/dev/spirits`
  - `apps/web/src/dev/SpiritsPlayground.tsx`: `toggleScramble`, `toggleTremor` and a card each
  - _Requirements: 7.2_

- [ ] 10. Idle-chunked text walking (not done)
  - `requestIdleCallback` with a `setTimeout` fallback; the walk is one synchronous pass
  - _Requirements: 2.3_

- [ ] 11. Random-subset ticks and a random-walk term in `tremorOffset` (not done)
  - Ticks rescramble all nodes by probability; `tremorOffset` is sines only
  - _Requirements: 2.4, 3.1_

- [ ] 12. Letter-permutation property for `scrambleText` (not done)
  - Not asserted in `scramble.prop.test.ts`
  - _Requirements: 1.3_

- [ ] 13. Tremor unit test for a redirected click and a working Enter key (not done)
  - `tremor.test.ts` has neither a forced-offset click redirect nor an Enter activation check
  - _Requirements: 4.4, 4.5_

- [ ] 14. Tremor reduced-motion marker and listener removal on `exorcise()` alone (not done)
  - The puff and cursor still animate under reduced motion; capture listeners go only when the signal aborts
  - _Requirements: 4.3, 5.1_

- [ ] 15. Tests for `SafetyNotice`, and a caller for it (not done)
  - No `safety-notice.test.ts`; the console uses its own React component instead
  - _Requirements: 6.1, 6.2, 6.3, 6.4, 6.5_
