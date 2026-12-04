/**
 * Messages between the extension's parts (chrome.runtime messaging).
 * The side panel ↔ content script link uses a long-lived port with RpcEndpoint.
 */

import type { Command } from '@possessed/console/types';

export const PORT_NAME = 'possessed-seance';
export const SETTINGS_KEY = 'possessed:settings';

/** Keyboard shortcuts declared in manifest.json. */
export type ShortcutId = 'toggle-possession' | 'enter-void' | 'start-exorcism';

export const SHORTCUT_COMMANDS: Record<ShortcutId, Command> = {
  'toggle-possession': { name: 'togglePossession' },
  'enter-void': { name: 'enterVoid' },
  'start-exorcism': { name: 'exorcise' },
};

/** Service worker or side panel → content script. */
export type ToContent =
  | { kind: 'possessed-ping' }
  | { kind: 'possessed-command'; command: Command };

/** Content script → service worker: fetch on the extension's behalf (CORS, host permissions). */
export interface FetchRequest {
  kind: 'possessed-fetch';
  url: string;
  /** 'bytes' returns base64 (images); 'json' parses the body (API calls). */
  as: 'bytes' | 'json';
  method?: 'GET' | 'POST';
  body?: string;
  headers?: Record<string, string>;
}

export type FetchReply =
  | { ok: true; status: number; contentType: string; base64?: string; json?: unknown }
  | { ok: false; error: string };

export type ContentReply =
  | { ok: true; value?: unknown }
  | { ok: false; error: string };

export function isFetchRequest(m: unknown): m is FetchRequest {
  if (!m || typeof m !== 'object') return false;
  const r = m as Record<string, unknown>;
  return r.kind === 'possessed-fetch' && typeof r.url === 'string' && (r.as === 'bytes' || r.as === 'json');
}

export function isToContent(m: unknown): m is ToContent {
  if (!m || typeof m !== 'object') return false;
  const r = m as Record<string, unknown>;
  if (r.kind === 'possessed-ping') return true;
  return r.kind === 'possessed-command' && !!r.command && typeof (r.command as { name?: unknown }).name === 'string';
}

/**
 * Pages Chrome never lets extensions script. Returns the reason, or null if the
 * page can be possessed (as far as the URL tells; injection may still fail).
 */
export function unsupportedReason(url: string | undefined): string | null {
  if (!url) return null;
  if (/^(chrome|edge|brave|opera|vivaldi|about|devtools|view-source|chrome-search|chrome-untrusted):/i.test(url)) {
    return "Chrome pages can't be possessed.";
  }
  if (/^chrome-extension:/i.test(url)) return "Extension pages can't be possessed, not even this one.";
  if (/^https:\/\/(chromewebstore\.google\.com|chrome\.google\.com\/webstore)/i.test(url)) {
    return "The Chrome Web Store can't be possessed.";
  }
  if (/^file:/i.test(url)) {
    return 'To possess local files, turn on "Allow access to file URLs" for Possessed in chrome://extensions.';
  }
  if (!/^https?:/i.test(url)) return "This kind of page can't be possessed.";
  return null;
}

/** Map a chrome.scripting error to what the user can do about it. */
export function classifyInjectionError(message: string): 'unsupported' | 'needs-access' | 'error' {
  if (/chrome:\/\/|chrome-extension:\/\/|extensions gallery|webstore|cannot be scripted/i.test(message)) return 'unsupported';
  if (/permission|cannot access|host/i.test(message)) return 'needs-access';
  return 'error';
}
