import type { Spirit, SpiritContext, SpiritId } from './types';
import { scrambleWord, lcgRng } from './scramble-core';
import { flashGuard } from '../host/motion';

const SKIP_TAGS = new Set([
  'SCRIPT', 'STYLE', 'NOSCRIPT', 'TEXTAREA', 'INPUT',
  'CODE', 'PRE', 'SELECT', 'OPTION',
]);

const MAX_NODES = 20_000;

export class Scramble implements Spirit {
  readonly id: SpiritId = 'scramble';
  readonly name = 'The Scramble';
  readonly condition = 'Dyslexia-like letter instability';
  readonly note =
    'Simulates visual letter instability that some people with dyslexia experience. ' +
    'This is a rough simulation. It cannot replicate lived experience.';

  private _originals = new Map<Text, string>();
  private _intensity = 0;
  private _active = false;
  private _doc: Document | null = null;
  private _observer: MutationObserver | null = null;
  private _tickCancel: (() => void) | null = null;
  private _tickInterval: ReturnType<typeof setInterval> | null = null;
  private _seed = Date.now();
  private _motion: SpiritContext['motion'] | null = null;
  // Tracks nodes we're currently writing to so the observer ignores them
  private _writingNodes = new WeakSet<Text>();

  get active(): boolean { return this._active; }

  possess(ctx: SpiritContext, intensity: number): void {
    if (this._active) this.exorcise();

    this._doc = ctx.doc;
    this._intensity = Math.max(0, Math.min(1, intensity));
    this._motion = ctx.motion;
    this._active = true;
    this._seed = Date.now();

    this._walkAndStore(ctx.doc);
    this._scrambleAll();

    if (ctx.motion.reduced) {
      // Static scramble only — no ticking
      return;
    }

    this._startTicking();
    this._startObserver(ctx.doc);
  }

  setIntensity(intensity: number): void {
    this._intensity = Math.max(0, Math.min(1, intensity));
  }

  exorcise(): void {
    this._stopTicking();
    this._stopObserver();
    this._restoreAll();
    this._originals.clear();
    this._active = false;
    this._doc = null;
    this._motion = null;
  }

  // ── private ──────────────────────────────────────────────────────────────

  private _shouldSkip(node: Node): boolean {
    // Skip the possessed host and its subtree
    if ((node as Element).tagName === 'POSSESSED-ROOT') return true;
    const parent = node.parentElement;
    if (!parent) return false;
    if (SKIP_TAGS.has(parent.tagName)) return true;
    if (parent.isContentEditable) return true;
    return false;
  }

  private _walkAndStore(doc: Document): void {
    const walker = doc.createTreeWalker(
      doc.body ?? doc.documentElement,
      NodeFilter.SHOW_TEXT,
      {
        acceptNode: (node) => {
          if (this._shouldSkip(node)) return NodeFilter.FILTER_REJECT;
          const text = (node as Text).data.trim();
          if (!text) return NodeFilter.FILTER_SKIP;
          return NodeFilter.FILTER_ACCEPT;
        },
      },
    );

    let count = 0;
    let current = walker.nextNode() as Text | null;
    while (current && count < MAX_NODES) {
      if (!this._originals.has(current)) {
        this._originals.set(current, current.data);
      }
      current = walker.nextNode() as Text | null;
      count++;
    }
  }

  private _scrambleAll(): void {
    const rng = lcgRng(this._seed);
    for (const [node, original] of this._originals) {
      const scrambled = this._scrambleString(original, rng);
      if (scrambled !== node.data) {
        this._writingNodes.add(node);
        node.data = scrambled;
      }
    }
  }

  private _scrambleString(text: string, rng: ReturnType<typeof lcgRng>): string {
    // Split into word-tokens and non-word tokens
    return text.replace(/[a-zA-ZÀ-ÿ]+/g, (word) => {
      // Only scramble this word if random roll < intensity × 0.35
      if (rng.next() > this._intensity * 0.35) return word;
      return scrambleWord(word, rng, this._intensity);
    });
  }

  private _restoreAll(): void {
    for (const [node, original] of this._originals) {
      if (node.isConnected && node.data !== original) {
        this._writingNodes.add(node);
        node.data = original;
      }
    }
  }

  private _startTicking(): void {
    const { fire, cancel } = flashGuard(() => {
      // Re-scramble from ORIGINALS each tick
      this._seed = Date.now();
      this._scrambleAll();
    }, 400);

    this._tickCancel = cancel;
    // Run the tick every 400 ms (flashGuard enforces min interval)
    this._tickInterval = setInterval(fire, 400);
  }

  private _stopTicking(): void {
    if (this._tickInterval !== null) {
      clearInterval(this._tickInterval);
      this._tickInterval = null;
    }
    if (this._tickCancel) {
      this._tickCancel();
      this._tickCancel = null;
    }
  }

  private _startObserver(doc: Document): void {
    this._observer = new MutationObserver((mutations) => {
      for (const m of mutations) {
        if (m.type !== 'childList') continue;
        for (const node of m.addedNodes) {
          if (node.nodeType === Node.TEXT_NODE) {
            const text = node as Text;
            // Ignore our own writes
            if (this._writingNodes.has(text)) {
              this._writingNodes.delete(text);
              continue;
            }
            if (!this._shouldSkip(text) && text.data.trim()) {
              this._originals.set(text, text.data);
            }
          } else if (node.nodeType === Node.ELEMENT_NODE) {
            // Walk new subtrees for text nodes
            this._walkAndStore(doc);
          }
        }
      }
    });

    this._observer.observe(doc.body ?? doc.documentElement, {
      childList: true,
      subtree: true,
    });
  }

  private _stopObserver(): void {
    this._observer?.disconnect();
    this._observer = null;
  }
}
