/**
 * Possessed — content script. Injected on demand (activeTab or a granted site).
 * Hosts the SeanceController for this page and talks to the side panel over a port.
 */

import {
  CloudProvider,
  KeyValueCache,
  PrebakedProvider,
  prepareImage,
} from '@possessed/core';
import type { AiProvider } from '@possessed/core';
import { RpcEndpoint, SeanceController } from '@possessed/console';
import type { Command, Settings } from '@possessed/console';
import { isToContent, PORT_NAME } from './shared/messages';
import type { ContentReply } from './shared/messages';
import { EXTENSION_DEFAULTS, loadSettings, onSettingsChanged } from './shared/settings-store';
import { imageFetch, PanelOnDeviceProvider, workerJsonFetch } from './content/bridges';

declare global {
  interface Window {
    __possessedContent?: boolean;
  }
}

function main(): void {
  if (window.__possessedContent) return; // already injected
  window.__possessedContent = true;

  let settings: Settings = EXTENSION_DEFAULTS;
  let panel: RpcEndpoint | null = null;
  const ready = loadSettings().then((s) => {
    settings = s;
    controller?.updateSettings(s);
  });

  const cache = new KeyValueCache({
    get: async (k) => (await chrome.storage.local.get(k))[k],
    set: async (k, v) => { await chrome.storage.local.set({ [k]: v }); },
  });

  const onDevice = new PanelOnDeviceProvider(() => panel);

  function providers(s: Settings): AiProvider[] {
    const list: AiProvider[] = [];
    // Reviewed answers exist only for the Haunted Hollow demo store.
    if (document.querySelector('[data-hh-id]')) {
      list.push(PrebakedProvider.fromUrl(new URL('/prebaked/haunted-hollow.json', location.origin).href));
    }
    list.push(onDevice);
    if (s.cloud && /^https?:\/\//.test(s.cloudEndpoint)) {
      list.push(new CloudProvider({ endpoint: s.cloudEndpoint, fetch: workerJsonFetch }));
    }
    return list;
  }

  let controller: SeanceController | null = null;
  const getController = (): SeanceController => {
    controller ??= new SeanceController({
      doc: document,
      settings,
      providers,
      prepareImage: (src) => prepareImage(src, { fetch: imageFetch }),
      cache,
    });
    return controller;
  };

  onSettingsChanged((s) => {
    settings = s;
    controller?.updateSettings(s);
  });

  async function run(command: Command): Promise<unknown> {
    await ready;
    return getController().run(command);
  }

  // One-off messages: pings and keyboard shortcuts from the service worker.
  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (!isToContent(message)) return false;
    if (message.kind === 'possessed-ping') {
      sendResponse(true);
      return false;
    }
    run(message.command)
      .then((value) => sendResponse({ ok: true, value } satisfies ContentReply))
      .catch((err: unknown) => sendResponse({ ok: false, error: err instanceof Error ? err.message : String(err) } satisfies ContentReply));
    return true;
  });

  // The side panel's long-lived connection.
  chrome.runtime.onConnect.addListener((port) => {
    if (port.name !== PORT_NAME) return;
    panel?.close('Replaced by a new panel');
    const rpc = new RpcEndpoint((m) => port.postMessage(m));
    panel = rpc;
    port.onMessage.addListener((m) => rpc.receive(m));

    rpc.handle('command', (c) => run(c as Command));
    rpc.handle('state', async () => { await ready; return getController().state; });

    let unsubscribe: (() => void) | null = null;
    void ready.then(() => {
      if (rpc.isClosed) return;
      const c = getController();
      unsubscribe = c.subscribe((s) => rpc.emit('state', s));
      rpc.emit('state', c.state);
    });

    port.onDisconnect.addListener(() => {
      rpc.close('The panel closed');
      unsubscribe?.();
      if (panel === rpc) panel = null;
      if (settings.releaseOnDisconnect && controller) {
        void controller.run({ name: 'cancel' }).catch(() => {});
        void controller.run({ name: 'releaseAll' }).catch(() => {});
      }
    });
  });
}

main();
