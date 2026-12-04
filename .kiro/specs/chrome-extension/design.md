# Design Document

## Overview

The extension has three runtime parts: a tiny service worker, a content script that owns the possession in the page, and a React side panel that renders the shared Séance Console. The console UI and the page-side controller live in `packages/console`, so the web demo (`/seance`) reuses them. `packages/core` stays free of React and `chrome.*`.

## Architecture

```
side panel (sidepanel.html)           content script (content.js, in the page)
  SeanceConsole (packages/console)      SeanceController -> createPossession(document)
  ExtensionBackend ── chrome.tabs.connect port (RpcEndpoint) ──> rpc 'command' / 'state'
  OnDeviceProvider (LanguageModel) <── 'ai.available|nameElement|describeImage' ── PanelOnDeviceProvider
                                         │ chrome.runtime.sendMessage 'possessed-fetch'
service worker (service-worker.js) <─────┘  routeMessage(): fetch images / cloud JSON, no cookies
  action click -> side panel; commands -> content script
```

- **Package split.** `packages/console` holds `SeanceController` (page side, no React), `RpcEndpoint`, the `ConsoleBackend` interface and the React UI. `apps/extension` supplies only the Chrome-specific parts. A path alias from `apps/web` was the alternative; a package was chosen so the extension and `/seance` import one public `index.ts`.
- **Build.** `apps/extension/scripts/build.ts` runs three Vite builds because Chrome needs different formats: `content.js` as an IIFE (executeScript cannot load modules), `service-worker.js` as one ES module, and the side panel page. It writes `manifest.json` with the version from `package.json`. The worker imports only types from the console and `packages/core` is marked `sideEffects: false`, which cut the worker from 1.27 MB to about 4 KB.
- **On-device AI context.** The Prompt API runs in the side panel. Chrome documents it for extensions from Chrome 138, and a model download needs a user gesture in a visible page, which the side panel is. The content script reaches it through the port.

## Components and Interfaces

`packages/console/src/types.ts`: `Settings`, `DEFAULT_SETTINGS`, `mergeSettings(base, patch): Settings`, `SeanceState`, `SpiritState`, `FeedItem`, `Command` (`audit | spirit | intensity | drainMode | releaseAll | togglePossession | enterVoid | exorcise | pause | resume | cancel | undo`), `Connection` (`connecting | ready | unsupported | needs-access | error`), `PACING_MS`.

`packages/console/src/rpc.ts`: `class RpcEndpoint { constructor(post, defaultTimeoutMs = 30000); handle(method, fn); on(name, cb); emit(name, payload?); request<T>(method, params?, timeoutMs?); receive(m: unknown); close(reason?) }`, `isWire`, `RpcClosedError`. A timeout of 0 waits forever, used for exorcisms.

`packages/console/src/controller.ts`: `class SeanceController { constructor(ControllerOptions); get state(): SeanceState; subscribe(cb); updateSettings(s); run(command): Promise<unknown>; destroy() }`. Options: `doc`, `settings`, `providers(settings)`, `prepareImage`, `cache`, `speech`.

`packages/console/src/backend.ts`: `interface ConsoleBackend { environment; version; getState; subscribe; command; getSettings; updateSettings; subscribeSettings; onDevice?; imageAccess?; retry?; voices }`, plus `LocalBackend` for tests.

`apps/extension/src/shared/messages.ts`: `PORT_NAME`, `SETTINGS_KEY`, `SHORTCUT_COMMANDS`, `ToContent`, `FetchRequest`, `FetchReply`, `isFetchRequest`, `isToContent`, `unsupportedReason(url)`, `classifyInjectionError(message)`.

`apps/extension/src/worker/router.ts`: `routeMessage(message, { fetch }): Promise<FetchReply | undefined>` and `MAX_FETCH_BYTES` (8 MiB). It has no `chrome.*`, so it is unit tested.

`apps/extension/src/content/bridges.ts`: `workerJsonFetch`, `imageFetch` (same-origin direct, others via the worker), `PanelOnDeviceProvider implements AiProvider`.

`apps/extension/src/sidepanel/panel-backend.ts`: `class ExtensionBackend implements ConsoleBackend`. The `?tab=<id>` query pins a tab for tests.

`apps/extension/src/shared/settings-store.ts`: `EXTENSION_DEFAULTS` (cloud off), `loadSettings`, `saveSettings`, `onSettingsChanged`.

## Data Models

- Settings are one JSON object under `possessed:settings` in `chrome.storage.local`. `mergeSettings` accepts only known keys with the right types and clamps `voiceRate` to 0.8–1.6.
- The AI answer cache is a `KeyValueCache` over `chrome.storage.local`, created in the content script.
- `SeanceState` is plain JSON so it crosses the port. The feed keeps the newest 50 items.
- Grimoire export uses `exportMarkdown` and `exportJson` from `packages/core`.

## Error Handling

- Pages Chrome blocks get `unsupportedReason`, checked before injection. Injection errors are mapped by `classifyInjectionError` to unsupported, needs-access or error.
- `RpcEndpoint.request` rejects on timeout, closed port, or a throwing `post`. The UI catches command failures and shows `seance.error`.
- The router converts network errors, aborts (20 s timeout) and oversized bodies into `{ ok: false, error }`.
- A page reload drops the port, and the panel reconnects after 400 ms.
- Cloud and image fetches never send cookies (`credentials: 'omit'`).

## Testing Strategy

- `apps/extension/src/worker/router.test.ts`: fetch routing, base64 images, POST JSON with error statuses, non-http refusal, size cap, network failure, plus `unsupportedReason`, `classifyInjectionError`, `isToContent`.
- `packages/console/src/rpc.test.ts`: requests, errors, timeouts, events, malformed input, close, dead port, and a property test that replies match their requests in any order.
- `packages/console/src/controller.test.ts`: audit, auto intensity, togglePossession, exorcism with undo, cloud gating, batching, errors, destroy.
- `packages/console/src/ui/console.test.tsx`: safety notice, labelled meter/switches/sliders, audit, empty Grimoire, About text, unsupported screen.
- `tests/e2e/extension.test.ts` (3 tests, persistent Chromium context with `apps/extension/dist-e2e`): worker-driven possession and exorcism of Haunted Hollow (99% to 0%, 38 fixes in the recorded run); console-driven exorcism with axe audits of the Séance, Grimoire and Settings tabs; the unsupported-page screen.

## Deviations from the brief

- **No offscreen document.** The brief asked to test `LanguageModel` in offscreen, side panel and worker contexts and pick the best. I chose the side panel from Chrome's documentation and did not measure each context. The `offscreen` permission and `offscreen/` folder are absent. This has not been verified on a device with Gemini Nano.
- **Cache location.** The `chrome.storage.local` cache is created in the content script, not the service worker. The worker does only fetches.
- **Lifecycle.** The worker does not manage an offscreen lifecycle. Navigation cleanup relies on the page discarding the content script, and on `releaseOnDisconnect` for panel close.
- **Console UI gaps.** There is no sound on/off setting, and feed rows show a source badge but no sigil.
- **Own build script** instead of `@crxjs/vite-plugin`.
- **Keyboard shortcuts** are handled by the worker, which messages the content script. They are not covered by an automated test.
- **CI.** `.github/workflows/ci.yml` runs lint, typecheck, unit tests and build. It does not run the Playwright extension test, which runs locally with `pnpm test:e2e`.
