/**
 * events.ts — typed event bus for the possession lifecycle.
 */

import type { AuditResult } from '../audit/axe';
import type { SpiritId } from '../spirits/types';

export interface AuditStartEvent { type: 'audit:start' }
export interface AuditDoneEvent  { type: 'audit:done'; result: AuditResult }
export interface LevelChangeEvent { type: 'level:change'; level: number; prev: number }
export interface SpiritIntensityEvent { type: 'spirit:intensity'; id: SpiritId; intensity: number }
export interface SpiritBanishedEvent  { type: 'spirit:banished'; id: SpiritId }

export type PossessionEvent =
  | AuditStartEvent
  | AuditDoneEvent
  | LevelChangeEvent
  | SpiritIntensityEvent
  | SpiritBanishedEvent;

type Listener<T extends PossessionEvent> = (event: T) => void;

type EventMap = {
  'audit:start':      AuditStartEvent;
  'audit:done':       AuditDoneEvent;
  'level:change':     LevelChangeEvent;
  'spirit:intensity': SpiritIntensityEvent;
  'spirit:banished':  SpiritBanishedEvent;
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
    this._listeners.get(type)?.forEach((l) => l(event));
  }

  clear(): void {
    this._listeners.clear();
  }
}
