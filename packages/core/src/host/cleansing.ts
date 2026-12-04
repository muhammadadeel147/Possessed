/**
 * cleansing.ts — the effect played after each fix (design-system.md):
 * - a 2px ectoplasm outline drawn as an overlay rect in the shadow host
 *   (the fixed element's own styles are never touched)
 * - a soft wisp of ≤ 40 canvas particles rising from the element over 900 ms
 * - under reduced motion / calm mode: a static outline for 600 ms, no particles
 *
 * No flashing: the outline fades in and out once (opacity drift, not a blink).
 */

import type { CleansingPort } from '../exorcism/orchestrator';
import type { MotionPolicy } from './motion';
import type { PossessedHost } from './possessed-host';

const ECTOPLASM = '#7CFFB2';
const WISP_MS = 900;
const STATIC_MS = 600;
const MAX_PARTICLES = 40;
const PER_FIX = 24;
const CANVAS_LAYER = 'possessed-cleansing-canvas';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  born: number;
  size: number;
}

export interface CleansingOptions {
  /** Scroll each element into view before its fix ("follow the ritual"). Default true. */
  follow?: boolean;
}

export class Cleansing implements CleansingPort {
  private readonly win: Window;
  private readonly follow: boolean;
  private particles: Particle[] = [];
  private canvas: HTMLCanvasElement | null = null;
  private ctx: CanvasRenderingContext2D | null = null;
  private raf: number | null = null;
  private outlineSeq = 0;
  private readonly timers = new Set<ReturnType<typeof setTimeout>>();
  private readonly outlines = new Set<string>();

  constructor(
    private readonly host: PossessedHost,
    private readonly doc: Document,
    private readonly motion: MotionPolicy,
    options: CleansingOptions = {},
  ) {
    this.win = doc.defaultView ?? window;
    this.follow = options.follow ?? true;
  }

  async before(el: Element, signal: AbortSignal): Promise<void> {
    if (!this.follow || signal.aborted) return;
    const r = el.getBoundingClientRect();
    const inView = r.top >= 0 && r.bottom <= this.win.innerHeight && r.left >= 0 && r.right <= this.win.innerWidth;
    if (inView) return;
    const smooth = !this.motion.reduced;
    el.scrollIntoView({ block: 'center', inline: 'nearest', behavior: smooth ? 'smooth' : 'auto' });
    if (smooth) await this.wait(350, signal);
  }

  after(el: Element): void {
    const r = el.getBoundingClientRect();
    if (r.width === 0 && r.height === 0) return; // hidden or <html>
    this.outline(r);
    if (!this.motion.reduced) this.wisp(r);
  }

  destroy(): void {
    for (const t of this.timers) clearTimeout(t);
    this.timers.clear();
    if (this.raf !== null) this.win.cancelAnimationFrame(this.raf);
    this.raf = null;
    for (const id of this.outlines) this.host.removeLayer(id);
    this.outlines.clear();
    this.host.removeLayer(CANVAS_LAYER);
    this.canvas = null;
    this.ctx = null;
    this.particles = [];
  }

  // ── outline ──────────────────────────────────────────────────────────────

  private outline(r: DOMRect): void {
    const id = `possessed-cleansing-outline-${++this.outlineSeq}`;
    const box = this.doc.createElement('div');
    box.setAttribute('aria-hidden', 'true');
    Object.assign(box.style, {
      position: 'fixed',
      left: `${r.left - 4}px`,
      top: `${r.top - 4}px`,
      width: `${r.width + 8}px`,
      height: `${r.height + 8}px`,
      border: `2px solid ${ECTOPLASM}`,
      borderRadius: '4px',
      boxShadow: '0 0 12px rgba(124, 255, 178, 0.45)',
      pointerEvents: 'none',
      zIndex: '5',
      boxSizing: 'border-box',
    } satisfies Partial<CSSStyleDeclaration>);

    const reduced = this.motion.reduced;
    if (!reduced) {
      box.style.opacity = '0';
      box.style.transition = 'opacity 300ms cubic-bezier(.2,.8,.2,1)';
    }
    this.host.addLayer(id, box);
    this.outlines.add(id);

    if (!reduced) {
      this.later(16, () => { box.style.opacity = '1'; });
      this.later(WISP_MS - 300, () => { box.style.opacity = '0'; });
    }
    this.later(reduced ? STATIC_MS : WISP_MS, () => {
      this.host.removeLayer(id);
      this.outlines.delete(id);
    });
  }

  // ── wisp ─────────────────────────────────────────────────────────────────

  private ensureCanvas(): boolean {
    if (this.ctx) return true;
    const canvas = this.doc.createElement('canvas');
    canvas.setAttribute('aria-hidden', 'true');
    Object.assign(canvas.style, { position: 'fixed', inset: '0', width: '100%', height: '100%', pointerEvents: 'none', zIndex: '6' });
    const ctx = canvas.getContext('2d');
    if (!ctx) return false; // no canvas support (e.g. tests): outline only
    const dpr = this.win.devicePixelRatio || 1;
    canvas.width = Math.round(this.win.innerWidth * dpr);
    canvas.height = Math.round(this.win.innerHeight * dpr);
    ctx.scale(dpr, dpr);
    this.host.addLayer(CANVAS_LAYER, canvas);
    this.canvas = canvas;
    this.ctx = ctx;
    return true;
  }

  private wisp(r: DOMRect): void {
    if (!this.ensureCanvas()) return;
    const now = performance.now();
    const room = MAX_PARTICLES - this.particles.length;
    const count = Math.min(PER_FIX, room);
    for (let i = 0; i < count; i++) {
      this.particles.push({
        x: r.left + Math.random() * r.width,
        y: r.top + r.height * (0.3 + Math.random() * 0.7),
        vx: (Math.random() - 0.5) * 0.3,
        vy: -(0.04 + Math.random() * 0.06), // px per ms, upward
        born: now + Math.random() * 150,
        size: 1.5 + Math.random() * 2.5,
      });
    }
    if (this.raf === null) this.raf = this.win.requestAnimationFrame((t) => this.frame(t));
  }

  private frame(t: number): void {
    const ctx = this.ctx;
    const canvas = this.canvas;
    if (!ctx || !canvas) { this.raf = null; return; }
    ctx.clearRect(0, 0, this.win.innerWidth, this.win.innerHeight);

    this.particles = this.particles.filter((p) => t - p.born < WISP_MS);
    for (const p of this.particles) {
      const age = Math.max(0, t - p.born);
      const life = age / WISP_MS;
      // Ease in, then fade out: a soft drift, never an on/off blink.
      const alpha = life < 0.2 ? life / 0.2 : 1 - (life - 0.2) / 0.8;
      ctx.beginPath();
      ctx.fillStyle = `rgba(124, 255, 178, ${(alpha * 0.7).toFixed(3)})`;
      ctx.arc(p.x + p.vx * age, p.y + p.vy * age, p.size * (1 - life * 0.5), 0, Math.PI * 2);
      ctx.fill();
    }

    this.raf = this.particles.length > 0 ? this.win.requestAnimationFrame((n) => this.frame(n)) : null;
  }

  // ── timers ───────────────────────────────────────────────────────────────

  private later(ms: number, fn: () => void): void {
    const t = setTimeout(() => { this.timers.delete(t); fn(); }, ms);
    this.timers.add(t);
  }

  private wait(ms: number, signal: AbortSignal): Promise<void> {
    return new Promise((resolve) => {
      const t = setTimeout(() => { this.timers.delete(t); resolve(); }, ms);
      this.timers.add(t);
      signal.addEventListener('abort', () => { clearTimeout(t); this.timers.delete(t); resolve(); }, { once: true });
    });
  }
}
