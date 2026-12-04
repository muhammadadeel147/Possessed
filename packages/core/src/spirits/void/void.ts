/**
 * void.ts — The Void spirit.
 *
 * The screen goes black and the browser speaks what a screen reader would
 * announce, one element at a time, with captions shown for sighted observers.
 */

import type { Spirit, SpiritContext, SpiritId } from '../types';
import { buildReadingOrder } from './a11y-tree';
import { announce } from './announcer';
import { VoidNavigator } from './navigator';
import { BrowserSpeech } from '../../host/speech-port';

const LAYER_ID = 'possessed-void';
const ONBOARDING =
  'Screen reader users navigate by listening. When a page has no labels, this is all they get.';

export class Void implements Spirit {
  readonly id: SpiritId = 'void';
  readonly name = 'The Void';
  readonly condition = 'Blindness / screen reader experience';
  readonly note =
    'Simulates navigating by listening only, as screen reader users do. ' +
    'This is a rough simulation. It cannot replicate lived experience.';

  private _overlay: HTMLElement | null = null;
  private _caption: HTMLElement | null = null;
  private _hud: HTMLElement | null = null;
  private _intensity = 0;
  private _active = false;
  private _host: SpiritContext['host'] | null = null;
  private _doc: Document | null = null;
  private _navigator = new VoidNavigator();
  private _speech = new BrowserSpeech();
  private _onboardingShown = false;
  private _motion: SpiritContext['motion'] | null = null;
  private _exitListeners = new Set<() => void>();

  get active(): boolean { return this._active; }

  onExit(cb: () => void): () => void {
    this._exitListeners.add(cb);
    return () => this._exitListeners.delete(cb);
  }

  possess(ctx: SpiritContext, intensity: number): void {
    if (this._active) this.exorcise();

    this._doc = ctx.doc;
    this._host = ctx.host;
    this._intensity = Math.max(0, Math.min(1, intensity));
    this._motion = ctx.motion;
    this._active = true;

    // Build the accessibility tree
    const nodes = buildReadingOrder(ctx.doc);

    // Build overlay
    this._buildOverlay(ctx.doc, intensity);

    // Wire navigator
    this._navigator.on('exit', () => {
      this._exitListeners.forEach((cb) => cb());
      this.exorcise();
    });

    this._navigator.on('move', () => {
      const node = this._navigator.currentNode;
      if (!node) return;
      const { text } = announce(node);
      this._showCaption(text);
      this._updateHud();
    });

    const speech = ctx.speech ?? this._speech;
    this._navigator.attach(ctx.doc, nodes, speech, ctx.signal);

    ctx.signal.addEventListener('abort', () => this.exorcise(), { once: true });

    // Onboarding
    if (!this._onboardingShown) {
      this._onboardingShown = true;
      this._showCaption(ONBOARDING);
      speech.speak(ONBOARDING);
      setTimeout(() => {
        // Auto-move to first node after onboarding
        if (this._active) this._navigator.moveTo(0);
      }, 2000);
    } else {
      this._navigator.moveTo(0);
    }
  }

  setIntensity(intensity: number): void {
    this._intensity = Math.max(0, Math.min(1, intensity));
    this._applyIntensity();
  }

  /**
   * Re-read an element after a fix, so the listener hears the change
   * ("Add to cart, button" where it used to say "button").
   * Returns true when the element was found and announced.
   */
  reread(el: Element): boolean {
    if (!this._active || !this._doc) return false;
    this._navigator.setNodes(buildReadingOrder(this._doc));
    this._updateHud();
    const i = this._navigator.indexOf(el);
    if (i < 0) return false;
    this._navigator.moveTo(i);
    return true;
  }

  exorcise(): void {
    this._navigator.detach();
    this._speech.cancel();
    if (this._host) this._host.removeLayer(LAYER_ID);
    this._overlay = null;
    this._caption = null;
    this._hud = null;
    this._active = false;
    this._doc = null;
    this._host = null;
    this._motion = null;
  }

  // ── private ──────────────────────────────────────────────────────────────

  private _buildOverlay(doc: Document, _intensity: number): void {
    const overlay = doc.createElement('div');
    overlay.setAttribute('aria-hidden', 'true');
    Object.assign(overlay.style, {
      position: 'fixed',
      inset: '0',
      zIndex: '10',
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      justifyContent: 'center',
      pointerEvents: 'auto',  // blocks mouse so user must use keyboard
    });
    this._overlay = overlay;

    // Caption area
    const caption = doc.createElement('div');
    caption.setAttribute('aria-hidden', 'true');
    Object.assign(caption.style, {
      maxWidth: '40ch',
      textAlign: 'center',
      fontFamily: '"IM Fell English SC", "Georgia", serif',
      fontSize: 'clamp(1.5rem, 4vw, 2.5rem)',
      color: '#ECE6D9',
      lineHeight: '1.4',
      padding: '32px',
      transition: this._motion?.reduced ? 'none' : 'opacity 600ms ease',
      opacity: '0',
      zIndex: '1',
    });
    this._caption = caption;

    // HUD
    const hud = doc.createElement('div');
    hud.setAttribute('aria-hidden', 'true');
    Object.assign(hud.style, {
      position: 'absolute',
      bottom: '24px',
      left: '0',
      right: '0',
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      gap: '8px',
      fontFamily: 'Inter, sans-serif',
      fontSize: '13px',
      color: '#A49FB0',
    });

    const keyHints = doc.createElement('div');
    keyHints.style.display = 'flex';
    keyHints.style.gap = '16px';
    keyHints.style.flexWrap = 'wrap';
    keyHints.style.justifyContent = 'center';
    keyHints.innerHTML = [
      '↓↑ navigate',
      'H heading',
      'B button',
      'K link',
      'Enter activate',
      'A autoplay',
      'Esc exit',
    ].map((hint) => `<span style="background:#1C1926;padding:3px 8px;border-radius:3px">${hint}</span>`).join('');

    const unnamedEl = doc.createElement('div');
    unnamedEl.id = 'possessed-void-unnamed';
    unnamedEl.textContent = `Unnamed elements heard: ${this._navigator.unnamedCount}`;

    const escHint = doc.createElement('div');
    escHint.style.color = '#7CFFB2';
    escHint.style.fontSize = '12px';
    escHint.textContent = 'Press Esc to leave the Void';

    hud.appendChild(unnamedEl);
    hud.appendChild(keyHints);
    hud.appendChild(escHint);
    this._hud = hud;

    overlay.appendChild(caption);
    overlay.appendChild(hud);

    this._host!.addLayer(LAYER_ID, overlay);
    this._applyIntensity();
  }

  private _applyIntensity(): void {
    if (!this._overlay) return;
    const i = this._intensity;
    if (i < 0.5) {
      // Dim silhouette: very dark with slight blur behind
      this._overlay.style.background = `rgba(7, 6, 11, ${0.88 + i * 0.1})`;
      this._overlay.style.backdropFilter = `blur(${(i * 4).toFixed(1)}px) brightness(0.05)`;
    } else {
      // Total black
      this._overlay.style.background = 'rgba(7, 6, 11, 0.98)';
      this._overlay.style.backdropFilter = 'none';
    }
  }

  private _showCaption(text: string): void {
    if (!this._caption || !this._motion) return;
    if (this._motion.reduced) {
      this._caption.textContent = text;
      this._caption.style.opacity = '1';
      return;
    }
    // Fade out → update → fade in
    this._caption.style.opacity = '0';
    setTimeout(() => {
      if (this._caption) {
        this._caption.textContent = text;
        this._caption.style.opacity = '1';
      }
    }, 150);
  }

  private _updateHud(): void {
    const unnamedEl = this._overlay?.querySelector('#possessed-void-unnamed');
    if (unnamedEl) {
      unnamedEl.textContent = `Unnamed elements heard: ${this._navigator.unnamedCount}`;
    }
  }
}
