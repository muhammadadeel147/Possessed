# Design Document

## Overview

Two spirits and one dialog, all in `packages/core/src`. The Scramble keeps a `Map<Text, string>` of original text and rewrites it from that map, so scrambling is never applied to already-scrambled text. The Tremor leaves the real pointer alone and instead redirects clicks to a shaken point, drawing a fake cursor in the host. Both keep their pure maths (`scramble-core.ts`, `tremorOffset`) separate from DOM work so property tests can reach it.

## Architecture

```
Scramble.possess(ctx, i)
  walk body text nodes → _originals (Map<Text,string>) → _scrambleAll() writes node.data
  reduced motion? stop.  else setInterval(400 ms) → flashGuard(…400) → reseed + _scrambleAll()
                             + MutationObserver(childList) → record new text nodes
Tremor.possess(ctx, i)
  hide cursor (adoptedStyleSheets | <style data-possessed-tremor>)
  host layer 'possessed-tremor-cursor' ← rAF: translate(real + tremorOffset)
  document capture listeners (pointerdown, mousedown, mouseup, click), removed by ctx.signal abort
SafetyNotice.show(doc, { onChoice }) → <dialog> in document.body → StoragePort
```

## Components and Interfaces

`spirits/scramble-core.ts`
- `interface Rng { next(): number }`, `lcgRng(seed: number): Rng`
- `scrambleWord(word: string, rng: Rng, _intensity: number): string` (intensity is accepted but not used)
- `tokenise(text: string): string[]`, `scrambleText(text: string, rng: Rng, intensity: number): string`

`spirits/scramble.ts`: `class Scramble implements Spirit` (`id: 'scramble'`). Constants `SKIP_TAGS` and `MAX_NODES = 20_000`. The word probability is `intensity × 0.35`.

`spirits/tremor.ts`
- `tremorOffset(t: number, intensity: number, seed: number): [number, number]`
- `tremorMaxAmplitude(intensity: number): number` (export alias of `maxAmplitude`)
- `class Tremor implements Spirit`: `get missCount(): number`, `onMiss(cb: (d: { intended: Element; hit: Element }) => void): () => void`.

`host/safety-notice.ts`
- `interface StoragePort { getItem(key): string | null; setItem(key, value): void }`, `class MemoryStorage`
- `type SafetyChoice = 'normal' | 'calm'`, `interface SafetyNoticeOptions { storage?; onChoice }`
- `class SafetyNotice { constructor(storage?: StoragePort); get seen(): boolean; show(doc: Document, opts: SafetyNoticeOptions): void }`. Storage key `possessed:safety-notice-seen`.

Exports in `index.ts`: `Scramble`, `scrambleText`, `lcgRng`, `Tremor`, `SafetyNotice`, `MemoryStorage`, `SafetyChoice`, `StoragePort`. `scrambleWord`, `tremorOffset` and `tokenise` are imported from their files in tests.

## Data Models

- Scramble state: `_originals: Map<Text, string>`, `_writingNodes: WeakSet<Text>`, `_seed` (reset to `Date.now()` per tick).
- Tremor amplitude: `2 + 26 × (max(0.1, i) − 0.1) / 0.9` px. Per-axis offset is `(Σ sin or cos / 3) × (amp / 3)`, so each axis is at most `amp / 3`.
- Mirror pairs: `b↔d`, `p↔q`, `m↔w`, `n↔u`, in both cases.

## Error Handling

- `scrambleWord` returns the word unchanged when it has fewer than 4 characters, or when no two interior letters exist to swap.
- `Scramble.possess` on an active spirit exorcises first. `Tremor.possess` does the same.
- `Scramble` restores only nodes that are still connected; nodes removed by the page are dropped.
- `Tremor` ignores a click if no element is under the shaken point.
- `SafetyNotice` uses `showModal()` when it exists and sets the `open` attribute otherwise.

## Testing Strategy

- `scramble.prop.test.ts`: `scrambleWord` keeps length (500 runs), first and last letters (500), and returns words under 4 letters unchanged (300). `scrambleText` keeps all non-word tokens exactly (300) and word lengths and boundary letters (300).
- `tremor.prop.test.ts`: magnitude ≤ `tremorMaxAmplitude(i) + 0.001` over `t` 0 to 100, intensity 0.01 to 1, seed 0 to 1000 (1,000 runs); `tremorMaxAmplitude` is non-decreasing from 0.1 to 1 (500 runs). Plus two unit checks (small at near-zero intensity, never `NaN`).
- `scramble.test.ts`: inactive before possess, exact `innerHTML` restored on exorcise, script and style text untouched, static mode under reduced motion stays active over 2 s of fake time.
- `tremor.test.ts`: inactive before possess, cursor layer added and removed, `<style data-possessed-tremor>` absent after exorcise, exorcise without possession does not throw, `missCount` starts at 0, a keyboard `keydown` Enter does not deactivate the spirit.
- `reversibility.prop.test.ts` now includes `scramble`, `tremor` and `void`.
- `scramble.prop.test.ts` runs through `runs(base)` in `test-support/runs.ts`, so the property guard can raise every test to 1,000 runs.

## Deviations from the brief

- **No idle chunking.** The brief asked for `requestIdleCallback` with a `setTimeout` fallback. `_walkAndStore` walks up to 20,000 nodes in one synchronous pass.
- **No random subset per tick.** Each tick re-seeds and scrambles every recorded node, with each word chosen by the `intensity × 0.35` probability. `scrambleWord` ignores its `intensity` argument.
- **Observer is off in static mode, and its own-write filter does nothing.** The observer watches `childList` only, so the `_writingNodes` set (meant to ignore own writes) never matters for text edits.
- **Permutation property not tested.** The brief asked for a per-word letter-permutation check. The tests cover length, boundary letters, non-word tokens and the under-4-letter rule only.
- **`tremorOffset` has no random walk.** It is three sines per axis, with each axis capped at `amp / 3`. The brief asked for sines plus a bounded random walk.
- **Capture listeners are on `document`, not `window`.** They are removed when the context `AbortSignal` aborts. `Tremor.exorcise()` alone does not remove them. The reversibility test aborts the signal, so it passes.
- **Puff under reduced motion.** The miss puff always animates, and the fake cursor keeps moving under reduced motion. The brief asked for a static marker.
- **Events.** The brief asked for a `'miss'` event. The code offers `onMiss(cb)` and `missCount`. Also, only `click` is redirected; the other three intercepted events are stopped and not replayed.
- **Tremor click test missing.** There is no unit test that redirects a click to a neighbouring tiny button. The keyboard test asserts the spirit stays active; it does not assert that Enter activates a button.
- **SafetyNotice is not wired in.** No caller in `apps/` or `packages/console` uses the core `SafetyNotice`; the console has its own React component of the same name driven by `settings.safetyAccepted`. The core class has no test file. The dialog is appended to `document.body`, not the shadow host. After a "calm" choice, a later `show` calls `onChoice('normal')`, not `'calm'`.
