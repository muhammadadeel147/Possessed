# Implementation Plan

- [x] 1. Build the shadow-DOM host
  - `packages/core/src/host/possessed-host.ts`: `PossessedHost`, `getPossessedHost`, `destroyPossessedHost`
  - Closed shadow root, `:host { all: initial }`, z-index 2147483646
  - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 1.6_

- [x] 2. Build the motion policy and flash guard
  - `packages/core/src/host/motion.ts`: `createMotionPolicy`, `flashGuard` (default 400 ms)
  - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5_

- [x] 3. Define spirit types and the registry
  - `spirits/types.ts` and `spirits/registry.ts` (`register`, `get`, `possess`, `setIntensity`, `exorcise`, `exorciseAll`, `onChange`)
  - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.7_

- [x] 4. Implement The Fog
  - `spirits/fog.ts`, tested in `spirits/fog.test.ts`
  - _Requirements: 4.1, 4.2, 4.3, 4.4_

- [x] 5. Implement The Drain
  - `spirits/drain.ts` with four modes and `setMode`; tested in `spirits/drain.test.ts`
  - Fix after the first property-test failure: save the original filter only on first possession
  - _Requirements: 5.1, 5.2, 5.3, 5.4, 5.5_

- [x] 6. Implement The Tunnel
  - `spirits/tunnel.ts` with rAF redraw and an `AbortSignal`-bound `mousemove` listener; tested in `spirits/tunnel.test.ts`
  - _Requirements: 6.1, 6.2, 6.3, 6.4_

- [x] 7. Add `createPossession`
  - `packages/core/src/index.ts`; tested in `packages/core/src/core.test.ts`
  - _Requirements: 7.1, 7.2_

- [x] 8. Write the reversibility property test
  - `spirits/reversibility.prop.test.ts`: random operation sequences, `exorciseAll()`, state comparison; 100 runs, `seed: 42`
  - _Requirements: 7.3_

- [x] 9. Build the `/dev/spirits` playground
  - `apps/web/src/dev/SpiritsPlayground.tsx`, route registered in `apps/web/src/App.tsx` when `import.meta.env.DEV`
  - _Requirements: 8.1, 8.2, 8.3_

- [ ] 10. Reversibility test on a random DOM with an `outerHTML` comparison (not done)
  - The shipped test uses one fixed DOM and four compared values
  - _Requirements: 7.3_

- [ ] 11. Property test for Drain interpolation (not done)
  - The shipped checks in `drain.test.ts` are example-based, not fast-check
  - _Requirements: 5.3_

- [ ] 12. Unit tests for the host, `flashGuard` and the registry (not done)
  - No `possessed-host.test.ts`, `motion.test.ts` or `registry.test.ts` exists
  - _Requirements: 1.1, 1.2, 2.3, 2.4, 3.4, 3.6_

- [ ] 13. Make the playground possess the embedded Haunted Hollow page (not done)
  - The playground applies spirits to its own document, not the iframe
  - _Requirements: 8.3_
