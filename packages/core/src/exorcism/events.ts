/**
 * events.ts — typed event bus for the possession and exorcism lifecycle.
 */

import type { AuditResult } from '../audit/axe';
import type { SpiritId } from '../spirits/types';
import type { ExorcismSummary, ExorcismTaskInfo, FixRecord } from './orchestrator';

export interface AuditStartEvent { type: 'audit:start' }
export interface AuditDoneEvent  { type: 'audit:done'; result: AuditResult }
export interface LevelChangeEvent { type: 'level:change'; level: number; prev: number }
export interface SpiritIntensityEvent { type: 'spirit:intensity'; id: SpiritId; intensity: number }
export interface SpiritBanishedEvent  { type: 'spirit:banished'; id: SpiritId }

export interface ExorcismStartEvent { type: 'exorcism:start'; total: number; levelBefore: number }
export interface FixStartEvent { type: 'fix:start'; task: ExorcismTaskInfo; index: number; total: number }
export interface FixDoneEvent { type: 'fix:done'; record: FixRecord; done: number; total: number }
export interface FixFailedEvent { type: 'fix:failed'; task: ExorcismTaskInfo; error: string }
export interface ExorcismProgressEvent { type: 'exorcism:progress'; done: number; total: number; level: number }
export interface ExorcismDoneEvent { type: 'exorcism:done'; summary: ExorcismSummary }

export type PossessionEvent =
  | AuditStartEvent
  | AuditDoneEvent
  | LevelChangeEvent
  | SpiritIntensityEvent
  | SpiritBanishedEvent
  | ExorcismStartEvent
  | FixStartEvent
  | FixDoneEvent
  | FixFailedEvent
  | ExorcismProgressEvent
  | ExorcismDoneEvent;

type Listener<T extends PossessionEvent> = (event: T) => void;

export type EventMap = {
  'audit:start':       AuditStartEvent;
  'audit:done':        AuditDoneEvent;
  'level:change':      LevelChangeEvent;
  'spirit:intensity':  SpiritIntensityEvent;
  'spirit:banished':   SpiritBanishedEvent;
  'exorcism:start':    ExorcismStartEvent;
  'fix:start':         FixStartEvent;
  'fix:done':          FixDoneEvent;
  'fix:failed':        FixFailedEvent;
  'exorcism:progress': ExorcismProgressEvent;
  'exorcism:done':     ExorcismDoneEvent;
};

export class EventBus {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- generic listener store
  private _listeners = new Map<string, Set<Listener<any>>>();

  on<K extends keyof EventMap>(
    type: K,
    listener: Listener<EventMap[K]>,
  ): () => void {
    if (!this._listeners.has(type)) this._listeners.set(type, new Set());
    this._listeners.get(type)!.add(listener);
    return () => this._listeners.get(type)?.delete(listener);
  }

  emit<K extends keyof EventMap>(type: K, event: EventMap[K]): void {
    // A broken listener (e.g. UI code) must never stop the ritual.
    this._listeners.get(type)?.forEach((l) => {
      try {
        l(event);
      } catch (err) {
        console.error(`[possessed] listener for ${type} failed`, err);
      }
    });
  }

  clear(): void {
    this._listeners.clear();
  }
}
