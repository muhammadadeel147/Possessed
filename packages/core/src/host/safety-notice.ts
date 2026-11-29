/**
 * SafetyNotice — one-time accessible dialog shown before the first possession.
 *
 * "Possessed simulates visual and motor effects including blur, motion and
 * shaking. Nothing flashes, but you can turn on Calm Mode to remove motion."
 *
 * Buttons: "Begin the séance" | "Begin in Calm Mode"
 * - Focus trapped while open
 * - Escape → dismiss (same as "Begin in Calm Mode")
 * - Choice persisted via StoragePort (in-memory default)
 */

export interface StoragePort {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export class MemoryStorage implements StoragePort {
  private _store = new Map<string, string>();
  getItem(key: string): string | null { return this._store.get(key) ?? null; }
  setItem(key: string, value: string): void { this._store.set(key, value); }
}

const STORAGE_KEY = 'possessed:safety-notice-seen';

export type SafetyChoice = 'normal' | 'calm';

export interface SafetyNoticeOptions {
  storage?: StoragePort;
  onChoice: (choice: SafetyChoice) => void;
}

export class SafetyNotice {
  private _storage: StoragePort;
  private _dialog: HTMLDialogElement | null = null;
  private _doc: Document | null = null;

  constructor(storage?: StoragePort) {
    this._storage = storage ?? new MemoryStorage();
  }

  /** Returns true if the notice has already been acknowledged. */
  get seen(): boolean {
    return this._storage.getItem(STORAGE_KEY) !== null;
  }

  /**
   * Show the dialog in the given document, calling onChoice when resolved.
   * If already seen, calls onChoice('normal') immediately.
   */
  show(doc: Document, opts: SafetyNoticeOptions): void {
    if (this.seen) {
      opts.onChoice('normal');
      return;
    }
    this._doc = doc;
    this._render(doc, opts);
  }

  private _resolve(choice: SafetyChoice, opts: SafetyNoticeOptions): void {
    this._storage.setItem(STORAGE_KEY, choice);
    this._close();
    opts.onChoice(choice);
  }

  private _close(): void {
    this._dialog?.remove();
    this._dialog = null;
    this._doc = null;
  }

  private _render(doc: Document, opts: SafetyNoticeOptions): void {
    const dialog = doc.createElement('dialog') as HTMLDialogElement;
    dialog.setAttribute('aria-modal', 'true');
    dialog.setAttribute('aria-labelledby', 'possessed-sn-title');
    dialog.setAttribute('aria-describedby', 'possessed-sn-desc');
    dialog.setAttribute('role', 'alertdialog');

    Object.assign(dialog.style, {
      position: 'fixed',
      inset: '0',
      margin: 'auto',
      zIndex: '2147483647',
      background: '#121019',
      color: '#ECE6D9',
      border: '1px solid #1C1926',
      borderRadius: '8px',
      padding: '32px',
      maxWidth: 'min(480px, 90vw)',
      width: '480px',
      fontFamily: 'Inter, sans-serif',
      fontSize: '16px',
      lineHeight: '1.6',
      boxShadow: '0 24px 64px rgba(0,0,0,0.6)',
    });

    dialog.innerHTML = `
      <h2 id="possessed-sn-title" style="
        font-family: 'IM Fell English SC', serif;
        font-size: 1.5rem;
        margin: 0 0 16px;
        color: #ECE6D9;
      ">Before we begin</h2>

      <p id="possessed-sn-desc" style="margin: 0 0 24px; color: #A49FB0;">
        Possessed simulates visual and motor effects including blur, motion and
        shaking. Nothing flashes, but you can turn on
        <strong style="color: #ECE6D9;">Calm Mode</strong> to remove motion.
      </p>

      <div style="display: flex; gap: 12px; flex-wrap: wrap;">
        <button
          id="possessed-sn-begin"
          style="
            flex: 1;
            padding: 12px 20px;
            background: transparent;
            border: 2px solid #7CFFB2;
            color: #7CFFB2;
            font-size: 14px;
            font-weight: 600;
            letter-spacing: 0.06em;
            cursor: pointer;
            border-radius: 4px;
            font-family: Inter, sans-serif;
          "
        >Begin the séance</button>

        <button
          id="possessed-sn-calm"
          style="
            flex: 1;
            padding: 12px 20px;
            background: #1C1926;
            border: 1px solid #1C1926;
            color: #ECE6D9;
            font-size: 14px;
            font-weight: 600;
            letter-spacing: 0.06em;
            cursor: pointer;
            border-radius: 4px;
            font-family: Inter, sans-serif;
          "
        >Begin in Calm Mode</button>
      </div>
    `;

    // Wire buttons
    const beginBtn = dialog.querySelector<HTMLButtonElement>('#possessed-sn-begin')!;
    const calmBtn = dialog.querySelector<HTMLButtonElement>('#possessed-sn-calm')!;

    beginBtn.addEventListener('click', () => this._resolve('normal', opts));
    calmBtn.addEventListener('click', () => this._resolve('calm', opts));

    // Escape → calm
    dialog.addEventListener('keydown', (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        this._resolve('calm', opts);
      }
      // Trap focus within the dialog
      if (e.key === 'Tab') {
        const focusable = Array.from(
          dialog.querySelectorAll<HTMLElement>('button, [href], input, [tabindex]:not([tabindex="-1"])'),
        );
        if (!focusable.length) return;
        const first = focusable[0]!;
        const last = focusable[focusable.length - 1]!;
        if (e.shiftKey && doc.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && doc.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    });

    this._dialog = dialog;
    doc.body.appendChild(dialog);

    // Show (native dialog API or polyfill)
    if (typeof dialog.showModal === 'function') {
      dialog.showModal();
    } else {
      dialog.setAttribute('open', '');
    }

    // Focus the primary button
    beginBtn.focus();
  }
}
