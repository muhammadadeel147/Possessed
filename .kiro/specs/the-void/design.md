# Design Document

## Overview

The Void turns the DOM into a flat list of `VirtualNode`s, speaks one at a time through a `SpeechPort`, and mirrors the text in a caption over an opaque overlay. The aim is to make unlabeled buttons, links and images audible. It implements the `Spirit` contract from `.kiro/steering/spirits.md`, so it can be exorcised exactly like the other five spirits.

## Architecture

```
Void (void.ts)  ── implements Spirit
 ├─ buildReadingOrder(doc)  → VirtualNode[]        (a11y-tree.ts)
 ├─ VoidNavigator           key handling, cursor,  (navigator.ts)
 │    └─ announce(node) → { text, unnamed }        (announcer.ts)
 │    └─ SpeechPort.speak / cancel                 (host/speech-port.ts)
 └─ overlay layer "possessed-void" in the shadow host (host/possessed-host.ts)
```

- The tree is built once on `possess()`. `reread()` rebuilds it after a fix.
- `VoidNavigator` emits `move`, `exit`, `autoplay-start` and `autoplay-stop`. `Void` listens to `move` to update the caption and HUD, and to `exit` to exorcise.
- All UI lives in the shadow host (`<possessed-root>`), which the walker skips. The page DOM is never modified, so exorcising only removes the layer and listeners.

## Components and Interfaces

`a11y-tree.ts`
```ts
export type VirtualNodeKind = 'landmark'|'heading'|'link'|'button'|'control'|'image'|'list'|'text';
export interface VirtualNode {
  el: Element; role: string; name: string; kind: VirtualNodeKind;
  level?: number; state?: string; focusable: boolean; unnamed: boolean;
}
export function buildReadingOrder(doc: Document): VirtualNode[];
```
Role comes from a local `getRole(el)` (tag and `role` attribute). The name comes from `computeAccessibleName` of `dom-accessibility-api`, with the filename fallback for images.

`announcer.ts`
```ts
export interface Announcement { text: string; unnamed: boolean }
export function announce(node: VirtualNode): Announcement;
```

`navigator.ts`
```ts
export type NavEvent = 'exit' | 'autoplay-start' | 'autoplay-stop' | 'move';
export class VoidNavigator {
  attach(doc: Document, nodes: VirtualNode[], speech: SpeechPort, signal: AbortSignal): void;
  detach(): void;
  setNodes(nodes: VirtualNode[]): void;   // keeps position by element
  moveTo(idx: number): void;
  indexOf(el: Element): number;
  on(event: NavEvent, cb: () => void): () => void;
  get currentNode(); get unnamedCount(); get index(); get total();
}
```

`host/speech-port.ts`
```ts
export interface SpeechPort { speak(text: string): void; cancel(): void }
export class BrowserSpeech implements SpeechPort { rate: number; voiceName?: string; /* pitch 0.9 */ }
export class FakeSpeech implements SpeechPort { readonly utterances: string[] }
```

`void.ts`
```ts
export class Void implements Spirit {
  possess(ctx: SpiritContext, intensity: number): void;
  setIntensity(intensity: number): void;
  reread(el: Element): boolean;
  onExit(cb: () => void): () => void;
  exorcise(): void;
}
```
`possess` uses `ctx.speech` when given and a private `BrowserSpeech` otherwise.

## Data Models

- `VirtualNode.unnamed` is true for an image with no `alt`, and for a link, button or form control with an empty accessible name.
- Autoplay state is `_autoplaying` plus one `setTimeout` handle with a fixed 250 ms gap.
- Caption colours and the HUD are inline styles on elements inside the host layer, not page CSS.

## Error Handling

- `BrowserSpeech` returns quietly when `speechSynthesis` is missing, so the caption still works.
- `moveTo` ignores out-of-range indexes. ArrowDown and ArrowUp clamp at the list ends. H, B and K do nothing when no later item of that kind exists.
- `filenameFromSrc` falls back to the raw `src` if URL parsing or decoding throws.
- Aborting the possession signal detaches the navigator, cancels speech and exorcises the Void.

## Testing Strategy

- `packages/core/src/spirits/void/a11y-tree.test.ts`: ten reading-order cases (named and unnamed button, filename fallback, `alt=""` skipped, heading level, `aria-hidden` and `display:none` skipped, list count, named and unnamed link) and six announcer cases ("Add to cart, button", "button", "IMG_4821.jpg, image", heading, required text input, navigation landmark).
- `packages/core/src/spirits/void/navigator.test.ts` with `FakeSpeech`: ArrowDown sequence speaks each item, H jumps to a heading, Esc emits `exit`, Enter on a button fires its click.
- `packages/core/src/spirits/reversibility.prop.test.ts`: the Void is registered alongside the other five spirits in the random possess/exorcise sequence property.
- Unnamed-element reporting on Haunted Hollow is exercised only indirectly (Haunted Hollow has planted `button-name`, `link-name` and `image-alt` bugs in `planted-bugs.json`).

## Deviations from the brief

- **Speech location.** The brief put `SpeechPort`, `BrowserSpeech` and `FakeSpeech` in `spirits/void/speech.ts`. They are in `host/speech-port.ts`, because the host layer owns that dependency.
- **Role lookup.** The brief asked for `getRole` from `dom-accessibility-api`. Only `computeAccessibleName` is imported. Roles come from a local tag-based `getRole`.
- **Text merging.** Only direct text nodes of block elements are read. Text inside inline elements such as `<span>` or `<strong>` is not read as part of a block.
- **Link fallback.** An unnamed link announces "link". The `href` filename fallback mentioned in the steering file is not implemented.
- **Navigator coverage.** The brief asked for an Enter-on-a-link test. The test activates a button. Link activation shares the same code path but is not tested separately.
- **Intensity below 0.5.** The brief asked for a 5%-opacity blurred silhouette. The code uses a translucent dark layer with `backdrop-filter: blur(...) brightness(0.05)`. At 0.5 and above it is alpha 0.98, not fully opaque.
- **Real screen reader setting.** The option to turn off our speech when a real screen reader is in use was not built.
- **Space key.** It stops new announcements but does not cancel speech already in progress.
- **Playwright check.** The "at least 10 unnamed interactive elements on Haunted Hollow home" test was not written.
- **Playground.** `/dev/spirits` has the Void toggle, an intensity control and a "▶ Autoplay (A)" button, which dispatches an `A` keydown on the document.
