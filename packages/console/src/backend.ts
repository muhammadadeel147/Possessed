/**
 * backend.ts — what the console UI talks to. The extension implements it over
 * a port to the content script; the web demo wraps a SeanceController directly.
 */

import type { Availability } from '@possessed/core';
import { SeanceController } from './controller';
import type { ControllerOptions } from './controller';
import { DEFAULT_SETTINGS, mergeSettings } from './types';
import type { Command, ConsoleState, Settings } from './types';

export interface OnDeviceControls {
  availability(): Promise<Availability>;
  /** Must be called from a user gesture. Progress is 0–1. */
  download(onProgress: (fraction: number) => void): Promise<boolean>;
}

export interface PermissionControls {
  granted(): Promise<boolean>;
  /** Must be called from a user gesture. */
  request(): Promise<boolean>;
}

export interface ConsoleBackend {
  readonly environment: 'extension' | 'web';
  readonly version: string;
  getState(): ConsoleState;
  subscribe(cb: (s: ConsoleState) => void): () => void;
  command(c: Command): Promise<unknown>;
  getSettings(): Settings;
  updateSettings(patch: Partial<Settings>): Promise<void>;
  subscribeSettings(cb: (s: Settings) => void): () => void;
  onDevice?: OnDeviceControls;
  /** Extension: optional host permission to fetch cross-origin images for AI. */
  imageAccess?: PermissionControls;
  /** Retry the connection (extension: also asks for site access when needed). */
  retry?(): Promise<void>;
  /** Voices for the Void, from this context's speechSynthesis. */
  voices(): string[];
}

/** Lists voice names, waiting briefly for browsers that load them asynchronously. */
export function speechVoiceNames(): string[] {
  if (typeof speechSynthesis === 'undefined') return [];
  return speechSynthesis
    .getVoices()
    .filter((v) => v.lang.toLowerCase().startsWith('en'))
    .map((v) => v.name);
}

export interface LocalBackendOptions extends Omit<ControllerOptions, 'settings'> {
  settings?: Partial<Settings>;
  version?: string;
  onDevice?: OnDeviceControls;
}

/** Console and page in one document (the web /seance demo, and tests). */
export class LocalBackend implements ConsoleBackend {
  readonly environment = 'web' as const;
  readonly version: string;
  readonly controller: SeanceController;
  readonly onDevice?: OnDeviceControls;
  private settings: Settings;
  private state: ConsoleState;
  private readonly listeners = new Set<(s: ConsoleState) => void>();
  private readonly settingsListeners = new Set<(s: Settings) => void>();

  constructor(options: LocalBackendOptions) {
    this.settings = mergeSettings(DEFAULT_SETTINGS, options.settings ?? {});
    this.version = options.version ?? '0.0.0';
    if (options.onDevice) this.onDevice = options.onDevice;
    this.controller = new SeanceController({ ...options, settings: this.settings });
    this.state = { connection: { status: 'ready' }, seance: this.controller.state };
    this.controller.subscribe((seance) => {
      this.state = { connection: { status: 'ready' }, seance };
      this.listeners.forEach((cb) => cb(this.state));
    });
  }

  getState(): ConsoleState { return this.state; }

  subscribe(cb: (s: ConsoleState) => void): () => void {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }

  command(c: Command): Promise<unknown> { return this.controller.run(c); }

  getSettings(): Settings { return this.settings; }

  async updateSettings(patch: Partial<Settings>): Promise<void> {
    this.settings = mergeSettings(this.settings, patch);
    this.controller.updateSettings(this.settings);
    this.settingsListeners.forEach((cb) => cb(this.settings));
  }

  subscribeSettings(cb: (s: Settings) => void): () => void {
    this.settingsListeners.add(cb);
    return () => this.settingsListeners.delete(cb);
  }

  voices(): string[] { return speechVoiceNames(); }

  destroy(): void {
    this.controller.destroy();
    this.listeners.clear();
    this.settingsListeners.clear();
  }
}
