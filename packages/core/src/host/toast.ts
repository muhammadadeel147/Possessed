/**
 * toast.ts — toasts in the shadow host (design-system.md):
 * bottom-left, at most 2 visible, auto-dismiss after 5 s, paused while
 * hovered or focused. Announced politely to screen readers.
 */

import type { MotionPolicy } from './motion';
import type { PossessedHost } from './possessed-host';

const LAYER = 'possessed-toasts';
const MAX_VISIBLE = 2;
const DEFAULT_MS = 5000;
const FADE_MS = 300;

interface Entry {
  el: HTMLElement;
  remaining: number;
  startedAt: number;
  timer: ReturnType<typeof setTimeout> | null;
}

export class Toasts {
  private region: HTMLElement | null = null;
  private readonly entries: Entry[] = [];

  constructor(
    private readonly host: PossessedHost,
    private readonly doc: Document,
    private readonly motion: MotionPolicy,
  ) {}

  /** Messages currently on screen, oldest first. */
  get messages(): string[] {
    return this.entries.map((e) => e.el.textContent ?? '');
  }

  show(message: string, durationMs = DEFAULT_MS): void {
    const region = this.ensureRegion();
    const el = this.doc.createElement('div');
    el.textContent = message;
    el.tabIndex = 0; // focusable so keyboard users can pause it
    Object.assign(el.style, {
      background: '#121019',
      color: '#ECE6D9',
      border: '1px solid rgba(124, 255, 178, 0.45)',
      boxShadow: '0 8px 24px rgba(0, 0, 0, 0.5), 0 0 12px rgba(124, 255, 178, 0.15)',
      borderRadius: '6px',
      padding: '10px 14px',
      font: '14px/1.5 Inter, system-ui, sans-serif',
      maxWidth: '320px',
      pointerEvents: 'auto',
      outlineOffset: '3px',
      transition: this.motion.reduced ? 'none' : `opacity ${FADE_MS}ms cubic-bezier(.2,.8,.2,1)`,
      opacity: this.motion.reduced ? '1' : '0',
    } satisfies Partial<CSSStyleDeclaration>);

    const entry: Entry = { el, remaining: durationMs, startedAt: Date.now(), timer: null };
    const pause = () => {
      if (entry.timer === null) return;
      clearTimeout(entry.timer);
      entry.timer = null;
      entry.remaining -= Date.now() - entry.startedAt;
    };
    const resume = () => {
      if (entry.timer !== null || !el.isConnected) return;
      if (el.matches(':hover') || el.contains(this.activeElement())) return;
      entry.startedAt = Date.now();
      entry.timer = setTimeout(() => this.dismiss(entry), Math.max(0, entry.remaining));
    };
    el.addEventListener('mouseenter', pause);
    el.addEventListener('focusin', pause);
    el.addEventListener('mouseleave', resume);
    el.addEventListener('focusout', resume);

    region.appendChild(el);
    this.entries.push(entry);
    while (this.entries.length > MAX_VISIBLE) this.dismiss(this.entries[0]!, true);

    if (!this.motion.reduced) setTimeout(() => { el.style.opacity = '1'; }, 16);
    entry.timer = setTimeout(() => this.dismiss(entry), durationMs);
  }

  destroy(): void {
    for (const e of this.entries) if (e.timer) clearTimeout(e.timer);
    this.entries.length = 0;
    this.host.removeLayer(LAYER);
    this.region = null;
  }

  private activeElement(): Element | null {
    return this.host.shadow.activeElement ?? this.doc.activeElement;
  }

  private dismiss(entry: Entry, immediate = false): void {
    const i = this.entries.indexOf(entry);
    if (i < 0) return;
    this.entries.splice(i, 1);
    if (entry.timer) clearTimeout(entry.timer);
    entry.timer = null;
    if (immediate || this.motion.reduced) {
      entry.el.remove();
      return;
    }
    entry.el.style.opacity = '0';
    setTimeout(() => entry.el.remove(), FADE_MS);
  }

  private ensureRegion(): HTMLElement {
    if (this.region) return this.region;
    const region = this.doc.createElement('div');
    region.setAttribute('role', 'status');
    region.setAttribute('aria-live', 'polite');
    Object.assign(region.style, {
      position: 'fixed',
      left: '16px',
      bottom: '16px',
      display: 'flex',
      flexDirection: 'column',
      gap: '8px',
      zIndex: '20',
      pointerEvents: 'none',
    } satisfies Partial<CSSStyleDeclaration>);
    this.host.addLayer(LAYER, region);
    this.region = region;
    return region;
  }
}
