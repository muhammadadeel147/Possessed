/**
 * The side panel's ConsoleBackend: follows the active tab, injects the content
 * script, keeps a port open to it, and answers on-device AI requests.
 */

import { OnDeviceProvider } from '@possessed/core';
import type { AiAnswer, ElementRequest, ImageRequest, PreparedImage } from '@possessed/core';
import { RpcEndpoint, speechVoiceNames } from '@possessed/console';
import type { Command, ConsoleBackend, ConsoleState, SeanceState, Settings } from '@possessed/console';
import { classifyInjectionError, PORT_NAME, unsupportedReason } from '../shared/messages';
import type { ToContent } from '../shared/messages';
import { EXTENSION_DEFAULTS, loadSettings, onSettingsChanged, saveSettings } from '../shared/settings-store';
import type { PlainImageRequest } from '../content/bridges';

const ALL_SITES = { origins: ['<all_urls>'] };

function base64ToBlob(b64: string, type = 'image/jpeg'): Blob {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type });
}

function originOf(url: string | undefined): string | null {
  try {
    return url ? new URL(url).origin : null;
  } catch {
    return null;
  }
}

export class ExtensionBackend implements ConsoleBackend {
  readonly environment = 'extension' as const;
  readonly version = chrome.runtime.getManifest().version;
  private state: ConsoleState = { connection: { status: 'connecting' }, seance: null };
  private settings: Settings = EXTENSION_DEFAULTS;
  private readonly listeners = new Set<(s: ConsoleState) => void>();
  private readonly settingsListeners = new Set<(s: Settings) => void>();
  private port: chrome.runtime.Port | null = null;
  private rpc: RpcEndpoint | null = null;
  private tabId: number | null = null;
  private tabUrl: string | undefined;
  private connecting: Promise<void> | null = null;
  private readonly onDeviceProvider = new OnDeviceProvider();
  /** Fixed tab from ?tab=<id> (tests and debugging); otherwise follow the active tab. */
  private readonly pinnedTab: number | null;

  constructor() {
    const pinned = Number(new URLSearchParams(location.search).get('tab'));
    this.pinnedTab = Number.isInteger(pinned) && pinned > 0 ? pinned : null;

    void loadSettings().then((s) => this.setSettings(s));
    onSettingsChanged((s) => this.setSettings(s));

    if (this.pinnedTab === null) {
      chrome.tabs.onActivated.addListener(() => void this.connect());
      chrome.windows?.onFocusChanged?.addListener(() => void this.connect());
    }
    chrome.tabs.onUpdated.addListener((id, info) => {
      // A reload or navigation removes the content script.
      if (id === this.tabId && info.status === 'complete') void this.connect(true);
    });
    void this.connect();
  }

  readonly onDevice = {
    availability: () => this.onDeviceProvider.availability('image'),
    download: (onProgress: (f: number) => void) => this.onDeviceProvider.downloadModel(onProgress),
  };

  readonly imageAccess = {
    granted: () => chrome.permissions.contains(ALL_SITES),
    request: () => chrome.permissions.request(ALL_SITES),
  };

  getState(): ConsoleState { return this.state; }
  getSettings(): Settings { return this.settings; }

  subscribe(cb: (s: ConsoleState) => void): () => void {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }

  subscribeSettings(cb: (s: Settings) => void): () => void {
    this.settingsListeners.add(cb);
    return () => this.settingsListeners.delete(cb);
  }

  async updateSettings(patch: Partial<Settings>): Promise<void> {
    this.setSettings(await saveSettings(patch));
  }

  voices(): string[] { return speechVoiceNames(); }

  async command(c: Command): Promise<unknown> {
    if (!this.rpc) throw new Error('Not connected to a page.');
    // Exorcisms can take minutes: no timeout.
    return this.rpc.request('command', c, 0);
  }

  async retry(): Promise<void> {
    const conn = this.state.connection;
    if (conn.status === 'needs-access') {
      const origin = originOf(this.tabUrl);
      if (origin) {
        const granted = await chrome.permissions.request({ origins: [`${origin}/*`] });
        if (!granted) return;
      }
    }
    await this.connect(true);
  }

  // ── internals ────────────────────────────────────────────────────────────

  private setState(next: Partial<ConsoleState>): void {
    this.state = { ...this.state, ...next };
    this.listeners.forEach((cb) => cb(this.state));
  }

  private setSettings(s: Settings): void {
    this.settings = s;
    this.settingsListeners.forEach((cb) => cb(s));
  }

  private disconnect(): void {
    this.rpc?.close('Switching pages');
    this.rpc = null;
    try {
      this.port?.disconnect();
    } catch {
      // already gone
    }
    this.port = null;
  }

  private connect(force = false): Promise<void> {
    if (this.connecting && !force) return this.connecting;
    this.connecting = this.doConnect().finally(() => { this.connecting = null; });
    return this.connecting;
  }

  private async doConnect(): Promise<void> {
    const tab = this.pinnedTab !== null
      ? await chrome.tabs.get(this.pinnedTab).catch(() => undefined)
      : (await chrome.tabs.query({ active: true, lastFocusedWindow: true }))[0];
    if (!tab?.id) {
      this.disconnect();
      this.setState({ connection: { status: 'error', message: 'No tab to possess.' }, seance: null });
      return;
    }
    if (tab.id === this.tabId && this.rpc && !this.rpc.isClosed && this.state.connection.status === 'ready') return;

    this.disconnect();
    this.tabId = tab.id;
    this.tabUrl = tab.url;
    this.setState({ connection: { status: 'connecting' }, seance: null });

    const reason = unsupportedReason(tab.url);
    if (reason) {
      this.setState({ connection: { status: 'unsupported', reason } });
      return;
    }

    try {
      await this.inject(tab.id);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      const kind = classifyInjectionError(message);
      if (kind === 'unsupported') this.setState({ connection: { status: 'unsupported', reason: "Chrome doesn't let extensions into this page." } });
      else if (kind === 'needs-access') {
        this.setState({ connection: { status: 'needs-access', origin: originOf(tab.url) ?? 'this site' } });
      } else this.setState({ connection: { status: 'error', message } });
      return;
    }

    this.openPort(tab.id);
  }

  private async inject(tabId: number): Promise<void> {
    try {
      const pong = await chrome.tabs.sendMessage(tabId, { kind: 'possessed-ping' } satisfies ToContent);
      if (pong) return;
    } catch {
      // not injected yet
    }
    await chrome.scripting.executeScript({ target: { tabId }, files: ['content.js'] });
  }

  private openPort(tabId: number): void {
    const port = chrome.tabs.connect(tabId, { name: PORT_NAME });
    const rpc = new RpcEndpoint((m) => port.postMessage(m));
    this.port = port;
    this.rpc = rpc;
    port.onMessage.addListener((m) => rpc.receive(m));
    port.onDisconnect.addListener(() => {
      rpc.close('The page went away');
      if (this.rpc !== rpc) return;
      this.rpc = null;
      this.port = null;
      this.setState({ connection: { status: 'connecting' }, seance: null });
      setTimeout(() => void this.connect(true), 400);
    });

    rpc.on('state', (s) => this.setState({ connection: { status: 'ready' }, seance: s as SeanceState }));

    // On-device AI runs here: Chrome exposes LanguageModel to extension pages,
    // and only a visible page can satisfy the user gesture a model download needs.
    rpc.handle('ai.available', () => this.onDeviceProvider.available());
    rpc.handle('ai.nameElement', (req) => this.onDeviceProvider.nameElement(req as ElementRequest));
    rpc.handle('ai.describeImage', async (p): Promise<AiAnswer | null> => {
      const { imageBase64, ...rest } = p as PlainImageRequest;
      const image: PreparedImage = { blob: base64ToBlob(imageBase64), base64: imageBase64, hash: '', width: 0, height: 0 };
      const req: ImageRequest = { ...rest, getImage: async () => image };
      return this.onDeviceProvider.describeImage(req);
    });
  }
}
