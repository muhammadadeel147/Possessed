/**
 * navigator.ts — virtual cursor for The Void.
 *
 * Key bindings (matches NVDA conventions):
 *   ↓ / ↑        next / previous item
 *   Tab / Shift+Tab  next / previous focusable
 *   H            next heading
 *   B            next button
 *   K            next link
 *   Enter        activate focused element
 *   Space        pause / resume speech
 *   Esc          exit the Void
 *   A            toggle autoplay
 */

import type { VirtualNode } from './a11y-tree';
import { announce } from './announcer';
import type { SpeechPort } from '../../host/speech-port';

export type NavEvent = 'exit' | 'autoplay-start' | 'autoplay-stop' | 'move';

export class VoidNavigator {
  private _nodes: VirtualNode[] = [];
  private _idx = -1;
  private _speech: SpeechPort | null = null;
  private _paused = false;
  private _autoplaying = false;
  private _autoplayTimer: ReturnType<typeof setTimeout> | null = null;
  private _listeners = new Map<NavEvent, Set<() => void>>();
  private _keyHandler: ((e: KeyboardEvent) => void) | null = null;
  private _doc: Document | null = null;
  private _unnamedCount = 0;

  get currentNode(): VirtualNode | null {
    return this._nodes[this._idx] ?? null;
  }

  get unnamedCount(): number { return this._unnamedCount; }
  get index(): number { return this._idx; }
  get total(): number { return this._nodes.length; }

  on(event: NavEvent, cb: () => void): () => void {
    if (!this._listeners.has(event)) this._listeners.set(event, new Set());
    this._listeners.get(event)!.add(cb);
    return () => this._listeners.get(event)!.delete(cb);
  }

  private _emit(event: NavEvent) {
    this._listeners.get(event)?.forEach((cb) => cb());
  }

  attach(doc: Document, nodes: VirtualNode[], speech: SpeechPort, signal: AbortSignal): void {
    this._doc = doc;
    this._nodes = nodes;
    this._speech = speech;
    this._idx = -1;
    this._unnamedCount = nodes.filter((n) => n.unnamed).length;

    this._keyHandler = (e: KeyboardEvent) => this._handleKey(e);
    doc.addEventListener('keydown', this._keyHandler, { capture: true, signal });
    signal.addEventListener('abort', () => this.detach(), { once: true });
  }

  /** Replace the reading order (e.g. after a fix gave an element a name). Keeps the position. */
  setNodes(nodes: VirtualNode[]): void {
    const current = this.currentNode?.el;
    this._nodes = nodes;
    this._unnamedCount = nodes.filter((n) => n.unnamed).length;
    const kept = current ? nodes.findIndex((n) => n.el === current) : -1;
    this._idx = kept >= 0 ? kept : Math.min(this._idx, nodes.length - 1);
  }

  /** Index of the reading-order item for an element, or -1. */
  indexOf(el: Element): number {
    return this._nodes.findIndex((n) => n.el === el || n.el.contains(el));
  }

  detach(): void {
    this._stopAutoplay();
    this._speech?.cancel();
    this._doc = null;
    this._keyHandler = null;
  }

  moveTo(idx: number): void {
    if (idx < 0 || idx >= this._nodes.length) return;
    this._idx = idx;
    this._announce(this._nodes[idx]!);
    this._emit('move');
  }

  private _next(): void {
    this.moveTo(Math.min(this._idx + 1, this._nodes.length - 1));
  }

  private _prev(): void {
    this.moveTo(Math.max(this._idx - 1, 0));
  }

  private _nextOfKind(kind: VirtualNode['kind']): void {
    for (let i = this._idx + 1; i < this._nodes.length; i++) {
      if (this._nodes[i]!.kind === kind) { this.moveTo(i); return; }
    }
  }

  private _nextFocusable(dir: 1 | -1): void {
    let i = this._idx + dir;
    while (i >= 0 && i < this._nodes.length) {
      if (this._nodes[i]!.focusable) { this.moveTo(i); return; }
      i += dir;
    }
  }

  private _activate(): void {
    const node = this.currentNode;
    if (!node) return;
    if (node.kind === 'link' || node.kind === 'button') {
      (node.el as HTMLElement).click();
    }
  }

  private _announce(node: VirtualNode): void {
    if (this._paused) return;
    const { text } = announce(node);
    this._speech?.speak(text);
  }

  private _startAutoplay(): void {
    this._autoplaying = true;
    this._emit('autoplay-start');
    this._idx = -1;
    const step = () => {
      if (!this._autoplaying) return;
      const next = this._idx + 1;
      if (next >= this._nodes.length) {
        this._autoplaying = false;
        this._emit('autoplay-stop');
        return;
      }
      this.moveTo(next);
      this._autoplayTimer = setTimeout(step, 250);
    };
    step();
  }

  private _stopAutoplay(): void {
    this._autoplaying = false;
    if (this._autoplayTimer !== null) {
      clearTimeout(this._autoplayTimer);
      this._autoplayTimer = null;
    }
  }

  private _handleKey(e: KeyboardEvent): void {
    switch (e.key) {
      case 'ArrowDown':
        e.preventDefault(); e.stopPropagation();
        this._next(); break;
      case 'ArrowUp':
        e.preventDefault(); e.stopPropagation();
        this._prev(); break;
      case 'Tab':
        e.preventDefault(); e.stopPropagation();
        this._nextFocusable(e.shiftKey ? -1 : 1); break;
      case 'h': case 'H':
        e.preventDefault(); e.stopPropagation();
        this._nextOfKind('heading'); break;
      case 'b': case 'B':
        e.preventDefault(); e.stopPropagation();
        this._nextOfKind('button'); break;
      case 'k': case 'K':
        e.preventDefault(); e.stopPropagation();
        this._nextOfKind('link'); break;
      case 'Enter':
        e.preventDefault(); e.stopPropagation();
        this._activate(); break;
      case ' ':
        e.preventDefault(); e.stopPropagation();
        this._paused = !this._paused;
        if (!this._paused) this._announce(this.currentNode ?? this._nodes[0]!);
        break;
      case 'Escape':
        e.preventDefault(); e.stopPropagation();
        this._emit('exit'); break;
      case 'a': case 'A':
        e.preventDefault(); e.stopPropagation();
        if (this._autoplaying) this._stopAutoplay();
        else this._startAutoplay();
        break;
    }
  }
}
