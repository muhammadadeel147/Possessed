/**
 * cache.ts — CachePort and implementations.
 *
 * - MemoryCache: default and test fallback.
 * - IndexedDbCache: web app.
 * - KeyValueCache: adapter over any async key-value store. The extension wraps
 *   chrome.storage.local with it (core never calls chrome.* itself).
 */

import type { AiAnswer } from './types';

export interface CachePort {
  get(key: string): Promise<AiAnswer | null>;
  set(key: string, value: AiAnswer): Promise<void>;
}

export class MemoryCache implements CachePort {
  private readonly _map = new Map<string, AiAnswer>();
  async get(key: string): Promise<AiAnswer | null> {
    return this._map.get(key) ?? null;
  }
  async set(key: string, value: AiAnswer): Promise<void> {
    this._map.set(key, value);
  }
}

/** Minimal async key-value interface (chrome.storage.local fits it via a thin wrapper). */
export interface KeyValueStore {
  get(key: string): Promise<unknown>;
  set(key: string, value: unknown): Promise<void>;
}

function isAnswer(v: unknown): v is AiAnswer {
  return !!v && typeof v === 'object' && typeof (v as AiAnswer).text === 'string' &&
    typeof (v as AiAnswer).source === 'string';
}

export class KeyValueCache implements CachePort {
  constructor(private readonly store: KeyValueStore, private readonly prefix = 'possessed-ai:') {}
  async get(key: string): Promise<AiAnswer | null> {
    const v = await this.store.get(this.prefix + key);
    return isAnswer(v) ? v : null;
  }
  async set(key: string, value: AiAnswer): Promise<void> {
    await this.store.set(this.prefix + key, value);
  }
}

const DB_NAME = 'possessed-ai';
const STORE = 'answers';

export class IndexedDbCache implements CachePort {
  private _db: Promise<IDBDatabase> | null = null;

  private db(): Promise<IDBDatabase> {
    if (!this._db) {
      this._db = new Promise((resolve, reject) => {
        const req = indexedDB.open(DB_NAME, 1);
        req.onupgradeneeded = () => req.result.createObjectStore(STORE);
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
    }
    return this._db;
  }

  async get(key: string): Promise<AiAnswer | null> {
    try {
      const db = await this.db();
      return await new Promise((resolve) => {
        const req = db.transaction(STORE, 'readonly').objectStore(STORE).get(key);
        req.onsuccess = () => resolve(isAnswer(req.result) ? req.result : null);
        req.onerror = () => resolve(null);
      });
    } catch {
      return null;
    }
  }

  async set(key: string, value: AiAnswer): Promise<void> {
    try {
      const db = await this.db();
      await new Promise<void>((resolve) => {
        const tx = db.transaction(STORE, 'readwrite');
        tx.objectStore(STORE).put(value, key);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      });
    } catch {
      // A failed cache write must never break a fix.
    }
  }
}

/** IndexedDB in browsers that have it, memory everywhere else. */
export function createWebCache(): CachePort {
  return typeof indexedDB === 'undefined' ? new MemoryCache() : new IndexedDbCache();
}
