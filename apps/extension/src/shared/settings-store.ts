/** Console settings in chrome.storage.local, shared by the side panel, content script and worker. */

// The types module only: the service worker must not bundle the whole console.
import { DEFAULT_SETTINGS, mergeSettings } from '@possessed/console/types';
import type { Settings } from '@possessed/console/types';
import { SETTINGS_KEY } from './messages';

/** Public Possessed API. Used only after the user turns on cloud AI. */
export const DEFAULT_CLOUD_ENDPOINT = 'https://possessed-rust.vercel.app/api';

/** Extension defaults: cloud AI is opt-in. */
export const EXTENSION_DEFAULTS: Settings = { ...DEFAULT_SETTINGS, cloud: false, cloudEndpoint: DEFAULT_CLOUD_ENDPOINT };

export async function loadSettings(): Promise<Settings> {
  const stored = await chrome.storage.local.get(SETTINGS_KEY);
  return mergeSettings(EXTENSION_DEFAULTS, stored[SETTINGS_KEY]);
}

export async function saveSettings(patch: Partial<Settings>): Promise<Settings> {
  const next = mergeSettings(await loadSettings(), patch);
  await chrome.storage.local.set({ [SETTINGS_KEY]: next });
  return next;
}

export function onSettingsChanged(cb: (s: Settings) => void): () => void {
  const listener = (changes: Record<string, chrome.storage.StorageChange>, area: string) => {
    if (area === 'local' && changes[SETTINGS_KEY]) cb(mergeSettings(EXTENSION_DEFAULTS, changes[SETTINGS_KEY].newValue));
  };
  chrome.storage.onChanged.addListener(listener);
  return () => chrome.storage.onChanged.removeListener(listener);
}
