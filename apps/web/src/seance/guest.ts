/**
 * Runs inside the Haunted Hollow iframe on /seance. Creates the controller on
 * this document and hands it to the parent's console.
 *
 * AI tiers: prebaked answers first, then on-device (Gemini Nano, when this
 * browser exposes it), then the free cloud fallback when the setting allows it.
 */
import { CloudProvider, OnDeviceProvider, PrebakedProvider, prepareImage } from '@possessed/core';
import type { AiProvider } from '@possessed/core';
import { SeanceController } from '@possessed/console';
import type { Settings } from '@possessed/console';
import type { SeanceHost } from './bridge';

export function resolveEndpoint(endpoint: string, origin: string): string {
  const e = endpoint.trim();
  if (!e) return '';
  try {
    return new URL(e, origin).href.replace(/\/+$/, '');
  } catch {
    return '';
  }
}

export function webProviders(settings: Settings, origin: string): AiProvider[] {
  const list: AiProvider[] = [
    PrebakedProvider.fromUrl(new URL('/prebaked/haunted-hollow.json', origin).href),
    new OnDeviceProvider(),
  ];
  const endpoint = settings.cloud ? resolveEndpoint(settings.cloudEndpoint, origin) : '';
  if (endpoint) list.push(new CloudProvider({ endpoint }));
  return list;
}

/** Start the guest. Returns a stop function (also called on pagehide). */
export function startGuest(host: SeanceHost, win: Window = window): () => void {
  const controller = new SeanceController({
    doc: win.document,
    settings: host.settings(),
    providers: (s) => webProviders(s, win.location.origin),
    prepareImage: (src) => prepareImage(src),
  });
  host.attach(controller);
  let stopped = false;
  const stop = () => {
    if (stopped) return;
    stopped = true;
    win.removeEventListener('pagehide', stop);
    host.detach(controller);
    controller.destroy();
  };
  win.addEventListener('pagehide', stop);
  return stop;
}
