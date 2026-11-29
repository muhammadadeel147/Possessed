import type { Spirit, SpiritContext, SpiritId } from './types';

const LAYER_ID = 'possessed-tremor-cursor';

/** Amplitude in px for a given intensity. Linear: 2 px @ 0.1 → 28 px @ 1.0. */
function maxAmplitude(intensity: number): number {
  return 2 + (28 - 2) * ((Math.max(0.1, intensity) - 0.1) / 0.9);
}

/**
 * tremorOffset — pure noise function.
 * Returns [dx, dy] pixel offsets based on time, intensity and seed.
 * Sum of 3 sines at 4–7 Hz plus a bounded random walk component.
 */
export function tremorOffset(
  t: number,
  intensity: number,
  seed: number,
): [number, number] {
  const amp = maxAmplitude(intensity);

  // Three sine waves per axis with slightly different frequencies and phases
  const freqs = [4.1, 5.7, 6.3];
  const phases = [seed % 6.28, (seed * 1.37) % 6.28, (seed * 2.71) % 6.28];

  let dx = 0;
  let dy = 0;
  for (let i = 0; i < 3; i++) {
    const f = freqs[i]!;
    const p = phases[i]!;
    dx += Math.sin(t * f * 2 * Math.PI + p);
    dy += Math.cos(t * f * 2 * Math.PI + p + 1.0);
  }

  // Normalise to [-1, 1] and scale by amplitude / 3
  dx = (dx / 3) * (amp / 3);
  dy = (dy / 3) * (amp / 3);

  return [dx, dy];
}

export { maxAmplitude as tremorMaxAmplitude };

/** Build the SVG cursor element. */
function buildCursor(doc: Document): HTMLElement {
  const wrap = doc.createElement('div');
  wrap.setAttribute('aria-hidden', 'true');
  Object.assign(wrap.style, {
    position: 'fixed',
    top: '0',
    left: '0',
    pointerEvents: 'none',
    zIndex: '2',
    willChange: 'transform',
  });

  // SVG arrow cursor in bone colour with ectoplasm glow
  wrap.innerHTML = `
    <svg width="20" height="24" viewBox="0 0 20 24" fill="none" xmlns="http://www.w3.org/2000/svg"
         style="filter: drop-shadow(0 0 3px #7CFFB2aa)">
      <path d="M2 2L2 18L6.5 13.5L9 20L11 19L8.5 12L14 12L2 2Z"
            fill="#ECE6D9" stroke="#07060B" stroke-width="1"/>
    </svg>`;

  return wrap;
}

export class Tremor implements Spirit {
  readonly id: SpiritId = 'tremor';
  readonly name = 'The Tremor';
  readonly condition = 'Motor tremor';
  readonly note =
    'Simulates how motor tremor affects pointer precision, making small targets hard to hit. ' +
    'This is a rough simulation. It cannot replicate lived experience.';

  private _intensity = 0;
  private _active = false;
  private _doc: Document | null = null;
  private _host: SpiritContext['host'] | null = null;
  private _cursor: HTMLElement | null = null;
  private _styleEl: HTMLStyleElement | null = null;
  private _rafId: number | null = null;
  private _startTime = 0;
  private _seed = 0;
  private _realX = 0;
  private _realY = 0;
  private _missCount = 0;
  private _missListeners = new Set<(detail: { intended: Element; hit: Element }) => void>();

  // Bound handler refs for cleanup
  private _onPointerMove: ((e: MouseEvent) => void) | null = null;
  private _onCapture: ((e: MouseEvent | PointerEvent) => void) | null = null;

  // WeakSet to mark synthetic events we dispatch (prevents recursion)
  private _synthetic = new WeakSet<Event>();

  get active(): boolean { return this._active; }
  get missCount(): number { return this._missCount; }

  onMiss(cb: (detail: { intended: Element; hit: Element }) => void): () => void {
    this._missListeners.add(cb);
    return () => this._missListeners.delete(cb);
  }

  possess(ctx: SpiritContext, intensity: number): void {
    if (this._active) this.exorcise();

    this._doc = ctx.doc;
    this._host = ctx.host;
    this._intensity = Math.max(0, Math.min(1, intensity));
    this._active = true;
    this._startTime = performance.now() / 1000;
    this._seed = Math.random() * 1000;
    this._missCount = 0;

    this._hideCursor(ctx.doc);
    this._buildCursor(ctx.doc, ctx.host);
    this._startTracking(ctx.doc, ctx.signal);
    this._startCapture(ctx.doc, ctx.signal);
  }

  setIntensity(intensity: number): void {
    this._intensity = Math.max(0, Math.min(1, intensity));
  }

  exorcise(): void {
    this._stopRaf();
    this._restoreCursor();
    if (this._host) this._host.removeLayer(LAYER_ID);
    this._cursor = null;
    this._active = false;
    this._doc = null;
    this._host = null;
    this._onPointerMove = null;
    this._onCapture = null;
  }

  // ── private ──────────────────────────────────────────────────────────────

  private _hideCursor(doc: Document): void {
    const css = '*, *::before, *::after { cursor: none !important; }';

    // Use adoptedStyleSheets when available (modern browsers), fall back to <style>
    const docAny = doc as Document & { adoptedStyleSheets?: CSSStyleSheet[] };
    if (Array.isArray(docAny.adoptedStyleSheets)) {
      const sheet = new CSSStyleSheet();
      sheet.replaceSync(css);
      docAny.adoptedStyleSheets = [...docAny.adoptedStyleSheets, sheet];
      _adoptedSheets.set(doc, sheet);
    } else {
      const style = doc.createElement('style');
      style.setAttribute('data-possessed-tremor', '1');
      style.textContent = css;
      doc.head.appendChild(style);
      this._styleEl = style;
    }
  }

  private _restoreCursor(): void {
    if (!this._doc) return;

    const docAny = this._doc as Document & { adoptedStyleSheets?: CSSStyleSheet[] };
    if (Array.isArray(docAny.adoptedStyleSheets)) {
      const sheet = _adoptedSheets.get(this._doc);
      if (sheet) {
        docAny.adoptedStyleSheets = docAny.adoptedStyleSheets.filter((s) => s !== sheet);
        _adoptedSheets.delete(this._doc);
      }
    }

    if (this._styleEl) {
      this._styleEl.remove();
      this._styleEl = null;
    }
  }

  private _buildCursor(doc: Document, host: SpiritContext['host']): void {
    this._cursor = buildCursor(doc);
    host.addLayer(LAYER_ID, this._cursor);
  }

  private _startTracking(doc: Document, signal: AbortSignal): void {
    this._onPointerMove = (e: MouseEvent) => {
      this._realX = e.clientX;
      this._realY = e.clientY;
    };
    doc.addEventListener('mousemove', this._onPointerMove, { passive: true, signal });

    const tick = () => {
      if (!this._cursor || !this._active) return;
      const t = performance.now() / 1000 - this._startTime;
      const [dx, dy] = tremorOffset(t, this._intensity, this._seed);
      const fakeX = this._realX + dx;
      const fakeY = this._realY + dy;
      this._cursor.style.transform = `translate(${fakeX.toFixed(1)}px, ${fakeY.toFixed(1)}px)`;
      this._rafId = requestAnimationFrame(tick);
    };
    this._rafId = requestAnimationFrame(tick);

    signal.addEventListener('abort', () => this._stopRaf(), { once: true });
  }

  private _startCapture(doc: Document, signal: AbortSignal): void {
    const handler = (e: MouseEvent | PointerEvent) => {
      // Let our own synthetic events through
      if (this._synthetic.has(e)) return;

      e.stopPropagation();
      e.preventDefault();

      const t = performance.now() / 1000 - this._startTime;
      const [dx, dy] = tremorOffset(t, this._intensity, this._seed);
      const fakeX = this._realX + dx;
      const fakeY = this._realY + dy;

      // Find element under shaken pointer, ignoring the possessed host
      const hitEl = this._elementAtPoint(doc, fakeX, fakeY);
      const intendedEl = this._elementAtPoint(doc, this._realX, this._realY);

      if (!hitEl) return;

      // Only dispatch a click (not raw pointer events — keyboard always works)
      if (e.type === 'click') {
        const synthetic = new MouseEvent('click', {
          bubbles: true,
          cancelable: true,
          clientX: fakeX,
          clientY: fakeY,
        });
        this._synthetic.add(synthetic);
        hitEl.dispatchEvent(synthetic);

        // Emit miss event when hit differs from intended
        if (intendedEl && hitEl !== intendedEl) {
          this._missCount++;
          for (const cb of this._missListeners) {
            cb({ intended: intendedEl, hit: hitEl });
          }
          this._showMissPuff(doc, fakeX, fakeY);
        }
      }
    };

    this._onCapture = handler;
    // Capture phase so we intercept before anything else
    for (const type of ['pointerdown', 'mousedown', 'mouseup', 'click'] as const) {
      doc.addEventListener(type, handler as EventListener, { capture: true, signal });
    }
  }

  private _elementAtPoint(doc: Document, x: number, y: number): Element | null {
    // Temporarily hide the shadow host so we can hit the real page
    const root = doc.querySelector('possessed-root') as HTMLElement | null;
    const prevVisibility = root?.style.visibility ?? '';
    if (root) root.style.visibility = 'hidden';
    const el = doc.elementFromPoint(x, y);
    if (root) root.style.visibility = prevVisibility;
    return el;
  }

  private _showMissPuff(doc: Document, x: number, y: number): void {
    if (!this._host) return;
    const puff = doc.createElement('div');
    Object.assign(puff.style, {
      position: 'fixed',
      left: `${x - 8}px`,
      top: `${y - 8}px`,
      width: '16px',
      height: '16px',
      borderRadius: '50%',
      background: 'rgba(224, 72, 95, 0.7)',
      pointerEvents: 'none',
      zIndex: '3',
      transition: 'opacity 400ms ease, transform 400ms ease',
    });
    this._host.addLayer(`puff-${Date.now()}`, puff);
    // Animate out
    requestAnimationFrame(() => {
      puff.style.opacity = '0';
      puff.style.transform = 'scale(2)';
      setTimeout(() => {
        puff.remove();
      }, 420);
    });
  }

  private _stopRaf(): void {
    if (this._rafId !== null) {
      cancelAnimationFrame(this._rafId);
      this._rafId = null;
    }
  }
}

// WeakMap to track adoptedStyleSheet references per document
const _adoptedSheets = new WeakMap<Document, CSSStyleSheet>();
