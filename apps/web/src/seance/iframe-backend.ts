/**
 * ConsoleBackend for /seance. The controller lives in the Haunted Hollow iframe
 * (see bridge.ts) and attaches itself here; until then the console shows
 * "connecting". Settings persist in localStorage.
 */
import { OnDeviceProvider } from '@possessed/core';
import { DEFAULT_SETTINGS, mergeSettings, speechVoiceNames } from '@possessed/console';
import type { Command, ConsoleBackend, ConsoleState, OnDeviceControls, SeanceController, Settings } from '@possessed/console';
import type { SeanceHost } from './bridge';

export const WEB_SETTINGS_KEY = 'possessed:web-settings';

/** The web demo opts in to the free cloud fallback (tech.md, privacy rule). */
export const WEB_DEFAULTS: Settings = { ...DEFAULT_SETTINGS, cloud: true, cloudEndpoint: '/api' };

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

function readSettings(storage: StorageLike | null): Settings {
  try {
    const raw = storage?.getItem(WEB_SETTINGS_KEY);
    return raw ? mergeSettings(WEB_DEFAULTS, JSON.parse(raw)) : WEB_DEFAULTS;
  } catch {
    return WEB_DEFAULTS;
  }
}

export class IframeBackend implements ConsoleBackend, SeanceHost {
  readonly environment = 'web' as const;
  readonly version: string;
  readonly onDevice?: OnDeviceControls;
  private controller: SeanceController | null = null;
  private unsubscribe: (() => void) | null = null;
  private state: ConsoleState = { connection: { status: 'connecting' }, seance: null };
  private settingsValue: Settings;
  private readonly listeners = new Set<(s: ConsoleState) => void>();
  private readonly settingsListeners = new Set<(s: Settings) => void>();
  private readonly storage: StorageLike | null;
  private readonly onRetry: (() => void) | undefined;

  constructor(options: { version?: string; storage?: StorageLike | null; onRetry?: () => void; onDevice?: OnDeviceControls | null } = {}) {
    this.version = options.version ?? '0.0.0';
    this.storage = options.storage === undefined ? safeLocalStorage() : options.storage;
    this.settingsValue = readSettings(this.storage);
    this.onRetry = options.onRetry;
    const onDevice = options.onDevice === undefined ? defaultOnDevice() : options.onDevice;
    if (onDevice) this.onDevice = onDevice;
  }

  // ── SeanceHost (called from the iframe) ──────────────────────────────────

  settings(): Settings {
    return this.settingsValue;
  }

  attach(controller: SeanceController): void {
    if (this.controller === controller) return;
    this.unsubscribe?.();
    this.controller = controller;
    controller.updateSettings(this.settingsValue);
    this.unsubscribe = controller.subscribe((seance) => this.set({ connection: { status: 'ready' }, seance }));
    this.set({ connection: { status: 'ready' }, seance: controller.state });
  }

  detach(controller: SeanceController): void {
    if (this.controller !== controller) return;
    this.unsubscribe?.();
    this.unsubscribe = null;
    this.controller = null;
    this.set({ connection: { status: 'connecting' }, seance: null });
  }

  /** The iframe left Haunted Hollow, so there is nothing to possess. */
  lost(message: string): void {
    if (this.controller) return;
    this.set({ connection: { status: 'error', message }, seance: null });
  }

  get attached(): boolean {
    return this.controller !== null;
  }

  // ── ConsoleBackend ───────────────────────────────────────────────────────

  getState(): ConsoleState {
    return this.state;
  }

  subscribe(cb: (s: ConsoleState) => void): () => void {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }

  command(c: Command): Promise<unknown> {
    if (!this.controller) return Promise.reject(new Error('The demo store is still loading.'));
    return this.controller.run(c);
  }

  getSettings(): Settings {
    return this.settingsValue;
  }

  async updateSettings(patch: Partial<Settings>): Promise<void> {
    this.settingsValue = mergeSettings(this.settingsValue, patch);
    try {
      this.storage?.setItem(WEB_SETTINGS_KEY, JSON.stringify(this.settingsValue));
    } catch {
      // Private mode or full storage: settings last for this visit only.
    }
    this.controller?.updateSettings(this.settingsValue);
    this.settingsListeners.forEach((cb) => cb(this.settingsValue));
  }

  subscribeSettings(cb: (s: Settings) => void): () => void {
    this.settingsListeners.add(cb);
    return () => this.settingsListeners.delete(cb);
  }

  async retry(): Promise<void> {
    this.set({ connection: { status: 'connecting' }, seance: null });
    this.onRetry?.();
  }

  voices(): string[] {
    return speechVoiceNames();
  }

  private set(state: ConsoleState): void {
    this.state = state;
    this.listeners.forEach((cb) => cb(state));
  }
}

function safeLocalStorage(): StorageLike | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

function defaultOnDevice(): OnDeviceControls | null {
  if (typeof window === 'undefined' || !('LanguageModel' in window)) return null;
  const provider = new OnDeviceProvider();
  return {
    availability: () => provider.availability('image'),
    download: (onProgress) => provider.downloadModel(onProgress),
  };
}
