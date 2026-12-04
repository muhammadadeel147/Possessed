/**
 * Shared types between the page side (SeanceController) and the console UI.
 * Everything here is plain data so it can cross a message port.
 */

import type { DrainMode, Grimoire, SpiritId, FixSource, Impact } from '@possessed/core';

export type Pacing = 'cinematic' | 'normal' | 'fast';

export const PACING_MS: Record<Pacing, number> = { cinematic: 700, normal: 350, fast: 0 };

export interface Settings {
  /** Remove motion from every effect (also follows prefers-reduced-motion). */
  calmMode: boolean;
  pacing: Pacing;
  /** Scroll each element into view before it is fixed. */
  followRitual: boolean;
  /** Send page snippets and images to the cloud AI endpoint. */
  cloud: boolean;
  /** Cloud AI endpoint, e.g. https://<project>.vercel.app/api or '/api'. */
  cloudEndpoint: string;
  /** Void speaking rate, 0.8–1.6. */
  voiceRate: number;
  /** SpeechSynthesisVoice.name, or '' to pick a local English voice. */
  voiceName: string;
  /** Release every spirit when the console disconnects (extension). */
  releaseOnDisconnect: boolean;
  /** The one-time motion and photosensitivity notice was accepted. */
  safetyAccepted: boolean;
}

export const DEFAULT_SETTINGS: Settings = {
  calmMode: false,
  pacing: 'normal',
  followRitual: true,
  cloud: false,
  cloudEndpoint: '',
  voiceRate: 1.15,
  voiceName: '',
  releaseOnDisconnect: true,
  safetyAccepted: false,
};

/** Validate untrusted settings (e.g. from storage) against the defaults. */
export function mergeSettings(base: Settings, patch: unknown): Settings {
  if (!patch || typeof patch !== 'object') return base;
  const p = patch as Record<string, unknown>;
  const out: Settings = { ...base };
  const bool = (k: keyof Settings) => {
    if (typeof p[k] === 'boolean') (out[k] as boolean) = p[k] as boolean;
  };
  (['calmMode', 'followRitual', 'cloud', 'releaseOnDisconnect', 'safetyAccepted'] as const).forEach(bool);
  if (p.pacing === 'cinematic' || p.pacing === 'normal' || p.pacing === 'fast') out.pacing = p.pacing;
  if (typeof p.cloudEndpoint === 'string') out.cloudEndpoint = p.cloudEndpoint.trim().slice(0, 300);
  if (typeof p.voiceRate === 'number' && Number.isFinite(p.voiceRate)) {
    out.voiceRate = Math.min(1.6, Math.max(0.8, p.voiceRate));
  }
  if (typeof p.voiceName === 'string') out.voiceName = p.voiceName.slice(0, 200);
  return out;
}

export interface SpiritState {
  id: SpiritId;
  name: string;
  condition: string;
  note: string;
  active: boolean;
  /** 0–1 */
  intensity: number;
  /** Intensity came from the audit rather than the user. */
  auto: boolean;
  /** Violation nodes in the last audit that feed this spirit. */
  violations: number;
}

export interface FeedItem {
  seq: number;
  ruleId: string;
  impact: Impact;
  source: FixSource;
  needsReview: boolean;
  text: string;
}

export interface ExorcismState {
  running: boolean;
  paused: boolean;
  done: number;
  total: number;
  cancelled: boolean;
}

export interface SeanceState {
  page: { url: string; hostname: string; title: string };
  /** Possession Level 0–100, null before the first audit. */
  level: number | null;
  audit: { at: string; violations: number; rules: number; durationMs: number } | null;
  auditing: boolean;
  spirits: SpiritState[];
  drainMode: DrainMode;
  exorcism: ExorcismState | null;
  /** Newest first, at most 50. */
  feed: FeedItem[];
  grimoire: Grimoire | null;
  /** Message for the polite live region; seq changes even if the text repeats. */
  announcement: { seq: number; text: string };
  error: string | null;
}

export type Command =
  | { name: 'audit' }
  | { name: 'spirit'; id: SpiritId; active: boolean; intensity?: number }
  | { name: 'intensity'; id: SpiritId; intensity: number }
  | { name: 'drainMode'; mode: DrainMode }
  | { name: 'releaseAll' }
  /** Keyboard shortcut: release everything, or possess every spirit the audit points to (not the Void). */
  | { name: 'togglePossession' }
  | { name: 'enterVoid' }
  | { name: 'exorcise' }
  | { name: 'pause' }
  | { name: 'resume' }
  | { name: 'cancel' }
  | { name: 'undo' };

export type Connection =
  | { status: 'connecting' }
  | { status: 'ready' }
  | { status: 'unsupported'; reason: string }
  | { status: 'needs-access'; origin: string }
  | { status: 'error'; message: string };

export interface ConsoleState {
  connection: Connection;
  seance: SeanceState | null;
}
