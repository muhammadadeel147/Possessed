# Design Document

## Overview

`packages/core` is framework-agnostic: no React and no `chrome.*`. A possession is a `PossessedHost` (one shadow-DOM element), a `MotionPolicy`, and a `SpiritRegistry` holding spirit objects. Each spirit keeps whatever it changed and can undo it. This spec covers the host, motion policy, registry, types, Fog, Drain, Tunnel, `createPossession` and the dev playground. The Scramble and Tremor are in the `scramble-and-tremor` spec.

## Architecture

```
createPossession(doc, options)
  ├─ getPossessedHost(doc) ─► <possessed-root> (closed shadow root, layers by id)
  ├─ createMotionPolicy(calmMode)
  ├─ SpiritRegistry ◄── Fog, Drain, Tunnel, Scramble, Tremor, Void
  └─ context(signal) ─► SpiritContext { doc, host, motion, speech?, signal }
```

- Overlay spirits (Fog, Tunnel) add one layer to the host and remove it on exorcise.
- The Drain works on the page itself: an inline `filter` on `<html>` plus a hidden SVG in `<body>`. It records the previous inline filter.
- The caller owns the `AbortSignal` in the context. The Tunnel (and later the Tremor) attach listeners with that signal.

## Components and Interfaces

`packages/core/src/host/possessed-host.ts`
- `class PossessedHost { constructor(doc: Document); get shadow(): ShadowRoot; addLayer(id: string, element: HTMLElement): void; removeLayer(id: string): void; getLayer(id: string): HTMLElement | undefined; destroy(): void }`
- `getPossessedHost(doc): PossessedHost` (one per document, in a `WeakMap`), `destroyPossessedHost(doc): void`.

`packages/core/src/host/motion.ts`
- `interface MotionPolicy { readonly reducedMotion: boolean; calmMode: boolean; readonly reduced: boolean; destroy(): void }`
- `createMotionPolicy(initialCalmMode = false): MotionPolicy`
- `flashGuard(fn: () => void, minIntervalMs = 400): { fire(): void; cancel(): void }`

`packages/core/src/spirits/types.ts`: `SpiritId`, `SpiritContext`, `Spirit` as in the requirements.

`packages/core/src/spirits/registry.ts`
- `class SpiritRegistry { register(spirit); get(id); possess(id, ctx, intensity); setIntensity(id, intensity); exorcise(id); exorciseAll(); onChange(listener): () => void; intensityOf(id): number | undefined; get ids }`

`fog.ts`: `class Fog implements Spirit` (layer id `possessed-fog`). `drain.ts`: `class Drain implements Spirit` with `setMode(mode: DrainMode)`; exports `interpolateMatrix(mode, t)`, `matrixValues(rows)`, `MATRICES`, `IDENTITY`; `type DrainMode`. `tunnel.ts`: `class Tunnel implements Spirit` (layer id `possessed-tunnel`).

`packages/core/src/index.ts`: `createPossession(doc: Document, options?: PossessionOptions): Possession`. In the shipped code `Possession` also carries the audit, ritual and toast members added in Stages 5 to 8.

Web app: `apps/web/src/dev/SpiritsPlayground.tsx` exports `SpiritsPlayground`, registered at `/dev/spirits` only when `import.meta.env.DEV`.

## Data Models

- Drain matrices are 3×3 RGB rows (for example protanopia `[[0.567, 0.433, 0], [0.558, 0.442, 0], [0, 0.242, 0.758]]`). `matrixValues` expands them to a 4×5 `feColorMatrix` string. `interpolateMatrix(mode, t)` is `identity + (mode − identity) × t`.
- `Drain._prevFilter: string | null` holds the original inline filter, set only on the first possession.
- Fog overlay style: `backdrop-filter: blur(i·6px) contrast(1 − 0.45i) brightness(1 − 0.1i)`.
- Tunnel radius in vmin: `45 − 37 × i`; gradient `transparent r → rgba(0,0,0,0.97) calc(r + 90px)`.

## Error Handling

- Registry `possess` and `setIntensity` throw `Spirit "<id>" not registered`; `exorcise` of an unknown id is a no-op.
- Every spirit's `exorcise()` is safe to call when inactive.
- Intensity is clamped to 0 to 1 in each spirit.
- Bug found by the reversibility property test on its first run: calling `Drain.possess` twice saved the Drain's own filter as the previous one, so `exorcise` never restored the page. Fix: `_prevFilter` is stored only when `!this._active`.

## Testing Strategy

- `fog.test.ts`, `drain.test.ts`, `tunnel.test.ts`: possess creates the overlay or filter; `setIntensity` updates styles; `exorcise` removes layers, SVG and filter, restores a prior filter, and (Tunnel) cancels the frame.
- `drain.test.ts` "Drain matrix interpolation": identity at 0, mode matrix at 1, values within [0, 1] (±0.001) for all four modes at seven intensity steps.
- `reversibility.prop.test.ts` (fast-check, happy-dom, `seed: 42`): arrays of 1 to 15 random `possess` / `setIntensity` / `exorcise` operations, then `exorciseAll()` and `host.destroy()`. Compares `<html>` filter, Drain SVG count, host presence and body text with the state before. `runs(100)` raises to the `FC_NUM_RUNS` floor when the property guard runs.
- `core.test.ts`: `createPossession` registers all six spirits and exposes `events` and `audit`.

## Deviations from the brief

- **Reversibility test scope.** The brief asked for a random DOM tree with random inline styles and an `outerHTML` comparison. The test uses one fixed two-element DOM and compares four values (filter, SVG count, host presence, body text). It also covers all six spirits, because it was extended in later stages.
- **Drain property test.** The brief asked for a fast-check property on interpolation. The shipped tests are example-based loops over modes and seven intensities.
- **`SpiritRegistry.possess` takes a context.** The brief listed `possess(id, intensity)`. The code is `possess(id, ctx, intensity)`, because spirits need a `SpiritContext`.
- **Host idempotency.** The brief said "a second create returns the same instance". That holds for `getPossessedHost(doc)`. Calling `new PossessedHost(doc)` twice reuses the element but creates a second wrapper object. The reversibility test and `makeMockCtx` construct hosts this way.
- **No direct unit tests for the host, motion policy, `flashGuard` or registry.** They are covered only through the spirit tests and the reversibility test.
- **Playground.** The file is `SpiritsPlayground.tsx`, not `spirits-playground.tsx`. It calls `createPossession(document)` on its own page, not on the embedded Haunted Hollow iframe, so the spirits affect the playground page.
- **`createPossession` return shape.** It returns more than `{ host, spirits, destroy }`, as listed under Components.
