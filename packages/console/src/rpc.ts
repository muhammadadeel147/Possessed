/**
 * rpc.ts — request/reply and events over any message channel (a chrome
 * runtime Port, a MessageChannel, or a function call in tests).
 *
 * Wire format is plain JSON-safe objects. Unknown or malformed messages are
 * ignored, because a port may also carry messages from other code.
 */

export type Wire =
  | { kind: 'request'; id: number; method: string; params?: unknown }
  | { kind: 'reply'; id: number; ok: true; value?: unknown }
  | { kind: 'reply'; id: number; ok: false; error: string }
  | { kind: 'event'; name: string; payload?: unknown };

type Handler = (params: unknown) => unknown | Promise<unknown>;

export function isWire(m: unknown): m is Wire {
  if (!m || typeof m !== 'object') return false;
  const w = m as Record<string, unknown>;
  if (w.kind === 'request') return typeof w.id === 'number' && typeof w.method === 'string';
  if (w.kind === 'reply') return typeof w.id === 'number' && typeof w.ok === 'boolean';
  if (w.kind === 'event') return typeof w.name === 'string';
  return false;
}

export class RpcClosedError extends Error {
  constructor(reason = 'Connection closed') {
    super(reason);
    this.name = 'RpcClosedError';
  }
}

export class RpcEndpoint {
  private nextId = 1;
  private closed = false;
  private readonly pending = new Map<
    number,
    { resolve: (v: unknown) => void; reject: (e: Error) => void; timer: ReturnType<typeof setTimeout> | null }
  >();
  private readonly handlers = new Map<string, Handler>();
  private readonly listeners = new Map<string, Set<(payload: unknown) => void>>();

  constructor(
    private readonly post: (m: Wire) => void,
    private readonly defaultTimeoutMs = 30_000,
  ) {}

  get isClosed(): boolean {
    return this.closed;
  }

  handle(method: string, fn: Handler): void {
    this.handlers.set(method, fn);
  }

  on(name: string, cb: (payload: unknown) => void): () => void {
    let set = this.listeners.get(name);
    if (!set) this.listeners.set(name, (set = new Set()));
    set.add(cb);
    return () => set!.delete(cb);
  }

  emit(name: string, payload?: unknown): void {
    if (this.closed) return;
    this.send({ kind: 'event', name, payload });
  }

  /** Send a request. timeoutMs 0 waits forever (e.g. a whole exorcism). */
  request<T = unknown>(method: string, params?: unknown, timeoutMs = this.defaultTimeoutMs): Promise<T> {
    if (this.closed) return Promise.reject(new RpcClosedError());
    const id = this.nextId++;
    return new Promise<T>((resolve, reject) => {
      const timer =
        timeoutMs > 0
          ? setTimeout(() => {
              this.pending.delete(id);
              reject(new Error(`${method} timed out after ${timeoutMs} ms`));
            }, timeoutMs)
          : null;
      this.pending.set(id, { resolve: resolve as (v: unknown) => void, reject, timer });
      if (!this.send({ kind: 'request', id, method, params })) {
        if (timer) clearTimeout(timer);
        this.pending.delete(id);
        reject(new RpcClosedError());
      }
    });
  }

  /** Feed an incoming message. */
  receive(m: unknown): void {
    if (this.closed || !isWire(m)) return;
    if (m.kind === 'event') {
      this.listeners.get(m.name)?.forEach((cb) => {
        try {
          cb(m.payload);
        } catch (err) {
          console.error(`[possessed] event ${m.name} handler failed`, err);
        }
      });
      return;
    }
    if (m.kind === 'reply') {
      const p = this.pending.get(m.id);
      if (!p) return;
      this.pending.delete(m.id);
      if (p.timer) clearTimeout(p.timer);
      if (m.ok) p.resolve(m.value);
      else p.reject(new Error(m.error));
      return;
    }
    void this.answer(m.id, m.method, m.params);
  }

  /** Reject every pending request and stop sending. */
  close(reason?: string): void {
    if (this.closed) return;
    this.closed = true;
    for (const p of this.pending.values()) {
      if (p.timer) clearTimeout(p.timer);
      p.reject(new RpcClosedError(reason));
    }
    this.pending.clear();
  }

  private async answer(id: number, method: string, params: unknown): Promise<void> {
    const fn = this.handlers.get(method);
    if (!fn) {
      this.send({ kind: 'reply', id, ok: false, error: `Unknown method: ${method}` });
      return;
    }
    try {
      const value = await fn(params);
      this.send({ kind: 'reply', id, ok: true, value });
    } catch (err) {
      this.send({ kind: 'reply', id, ok: false, error: err instanceof Error ? err.message : String(err) });
    }
  }

  private send(m: Wire): boolean {
    if (this.closed) return false;
    try {
      this.post(m);
      return true;
    } catch {
      // The other side went away (e.g. a closed port).
      this.close('Connection closed');
      return false;
    }
  }
}
