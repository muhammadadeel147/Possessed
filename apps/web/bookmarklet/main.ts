/**
 * The Possessed bookmarklet: possession only. Spirits, an audit and the
 * Possession Level in a small panel inside the <possessed-root> shadow host.
 * No AI and no exorcism (the extension does those).
 *
 * Built by apps/web/vite.config.ts into public/bookmarklet.js (one IIFE).
 */
import { BrowserSpeech, createPossession, intensitiesFromAudit, levelSentence } from '@possessed/core';
import type { Possession, SpiritId, Void } from '@possessed/core';

declare global {
  interface Window {
    __possessedBookmarklet?: { toggle(): void; destroy(): void };
  }
}

const SPIRITS: { id: SpiritId; name: string; condition: string }[] = [
  { id: 'fog', name: 'The Fog', condition: 'low vision' },
  { id: 'drain', name: 'The Drain', condition: 'colour vision deficiency' },
  { id: 'tunnel', name: 'The Tunnel', condition: 'tunnel vision' },
  { id: 'scramble', name: 'The Scramble', condition: 'dyslexia-like letter instability' },
  { id: 'tremor', name: 'The Tremor', condition: 'motor tremor' },
  { id: 'void', name: 'The Void', condition: 'screen reader' },
];
const FALLBACK_INTENSITY = 0.35;
const LAYER = 'bookmarklet-panel';

const CSS = `
.pb { position: fixed; right: 16px; bottom: 16px; width: min(320px, calc(100vw - 32px)); max-height: calc(100vh - 32px);
  overflow-y: auto; box-sizing: border-box; padding: 14px 16px 16px; pointer-events: auto;
  background: #121019; color: #ece6d9; border: 1px solid #3a3548; border-radius: 12px;
  box-shadow: 0 16px 48px rgba(0,0,0,.55); font: 14px/1.5 Inter, system-ui, -apple-system, "Segoe UI", sans-serif; }
.pb *, .pb *::before, .pb *::after { box-sizing: border-box; }
.pb :focus-visible { outline: 2px solid #7cffb2; outline-offset: 2px; }
.pb-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 8px; }
.pb-title { margin: 0; font: 400 24px/1.1 "IM Fell English SC", Georgia, serif; color: #ece6d9; }
.pb p { margin: 0 0 10px; }
.pb-muted { color: #b9b4c4; font-size: 13px; }
.pb button { font: inherit; color: inherit; cursor: pointer; }
.pb-x { width: 32px; height: 32px; border: 1px solid #3a3548; border-radius: 8px; background: #1c1926; font-size: 18px; line-height: 1; }
.pb-btn { min-height: 36px; padding: 6px 12px; border: 1px solid #3a3548; border-radius: 8px; background: #1c1926; }
.pb-btn:hover, .pb-x:hover { border-color: #7cffb2; }
.pb-primary { border: 2px solid #7cffb2; background: transparent; color: #7cffb2; font-weight: 600; }
.pb-row { display: flex; flex-wrap: wrap; gap: 8px; }
.pb-track { position: relative; height: 12px; border-radius: 6px; background: #1c1926; overflow: hidden; margin: 6px 0 4px; }
.pb-fill { height: 100%; width: 0; background: linear-gradient(90deg, #7cffb2, #f5c66b 50%, #e0485f); transition: width .3s cubic-bezier(.2,.8,.2,1); }
.pb-level { font-size: 22px; font-weight: 600; margin: 0; }
.pb-spirits { list-style: none; margin: 10px 0; padding: 0; display: grid; gap: 6px; }
.pb-spirit { width: 100%; min-height: 40px; text-align: left; padding: 6px 10px; border: 1px solid #3a3548; border-radius: 8px; background: #1c1926; }
.pb-spirit[aria-pressed="true"] { border-color: #7cffb2; box-shadow: 0 0 0 3px rgba(124,255,178,.25); }
.pb-spirit small { display: block; color: #b9b4c4; font-size: 12px; }
.pb a { color: #b3a6ff; }
.pb-sr { position: absolute; width: 1px; height: 1px; margin: -1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
@media (prefers-reduced-motion: reduce) { .pb-fill { transition: none; } }
`;

function el<K extends keyof HTMLElementTagNameMap>(
  doc: Document,
  tag: K,
  attrs: Record<string, string> = {},
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = doc.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  if (text !== undefined) node.textContent = text;
  return node;
}

export interface Panel {
  destroy(): void;
}

/** Opens the panel on `doc`. `origin` is where the bookmarklet came from (for links). */
export function openPanel(doc: Document, origin: string): Panel {
  let possession: Possession | null = null;
  const controllers = new Map<SpiritId, AbortController>();
  let calm = false;
  let destroyed = false;

  const ensure = (): Possession => {
    possession ??= createPossession(doc, { calmMode: calm, speech: new BrowserSpeech() });
    return possession;
  };

  // Build the panel inside the shadow host.
  const p = ensure();
  const root = el(doc, 'div');
  const style = el(doc, 'style');
  style.textContent = CSS;
  const panel = el(doc, 'section', { class: 'pb', role: 'region', 'aria-labelledby': 'pb-title' });
  root.append(style, panel);

  const head = el(doc, 'div', { class: 'pb-head' });
  const title = el(doc, 'h2', { class: 'pb-title', id: 'pb-title', tabindex: '-1' }, 'Possessed');
  const close = el(doc, 'button', { class: 'pb-x', type: 'button', 'aria-label': 'Close Possessed and release every spirit' }, '×');
  head.append(title, close);
  const status = el(doc, 'p', { class: 'pb-sr', role: 'status', 'aria-live': 'polite' });
  const body = el(doc, 'div');
  panel.append(head, body, status);
  p.host.addLayer(LAYER, root);

  const announce = (text: string) => {
    status.textContent = '';
    setTimeout(() => (status.textContent = text), 50);
  };

  function showNotice(): void {
    body.replaceChildren();
    const text = el(
      doc,
      'p',
      {},
      'Possessed simulates visual and motor effects including blur, motion and shaking. Nothing flashes, but Calm Mode removes motion.',
    );
    const row = el(doc, 'div', { class: 'pb-row' });
    const begin = el(doc, 'button', { class: 'pb-btn pb-primary', type: 'button' }, 'Begin the séance');
    const calmBtn = el(doc, 'button', { class: 'pb-btn', type: 'button' }, 'Begin in Calm Mode');
    begin.addEventListener('click', () => void start(false));
    calmBtn.addEventListener('click', () => void start(true));
    row.append(begin, calmBtn);
    body.append(text, row);
    begin.focus();
  }

  const meter = el(doc, 'div', {
    class: 'pb-track',
    role: 'meter',
    'aria-label': 'Possession Level',
    'aria-valuemin': '0',
    'aria-valuemax': '100',
    'aria-valuenow': '0',
    'aria-valuetext': 'Not measured yet',
  });
  const fill = el(doc, 'div', { class: 'pb-fill' });
  meter.append(fill);
  const levelText = el(doc, 'p', { class: 'pb-level' }, 'Measuring…');
  const sentence = el(doc, 'p', { class: 'pb-muted' });
  const buttons = new Map<SpiritId, HTMLButtonElement>();

  function setLevel(level: number): void {
    meter.setAttribute('aria-valuenow', String(level));
    meter.setAttribute('aria-valuetext', `${level}% possessed`);
    fill.style.width = `${level}%`;
    levelText.textContent = `${level}%`;
    sentence.textContent = levelSentence(level);
  }

  function refresh(): void {
    for (const [id, button] of buttons) {
      button.setAttribute('aria-pressed', String(!!possession?.spirits.get(id)?.active));
    }
  }

  function release(id: SpiritId): void {
    const current = possession;
    if (!current?.spirits.get(id)?.active) return;
    current.spirits.exorcise(id);
    controllers.get(id)?.abort();
    controllers.delete(id);
  }

  function toggle(id: SpiritId, name: string): void {
    const current = ensure();
    if (current.spirits.get(id)?.active) {
      release(id);
      announce(`${name} released.`);
    } else {
      const auto = current.lastAudit ? intensitiesFromAudit(current.lastAudit.violations)[id] : 0;
      const intensity = auto || FALLBACK_INTENSITY;
      const ac = new AbortController();
      controllers.set(id, ac);
      current.spirits.possess(id, current.context(ac.signal), intensity);
      announce(
        id === 'void'
          ? 'The Void is here. Arrow keys move, A reads everything, Esc leaves.'
          : `${name} is here, at ${Math.round(intensity * 100)}%.`,
      );
    }
    refresh();
  }

  async function start(calmMode: boolean): Promise<void> {
    calm = calmMode;
    const current = ensure();
    current.motion.calmMode = calmMode;
    (current.spirits.get('void') as Void | undefined)?.onExit(() => {
      controllers.get('void')?.abort();
      controllers.delete('void');
      refresh();
      announce('You left the Void.');
    });
    body.replaceChildren();
    const list = el(doc, 'ul', { class: 'pb-spirits', 'aria-label': 'Spirits' });
    for (const s of SPIRITS) {
      const li = el(doc, 'li');
      const b = el(doc, 'button', { class: 'pb-spirit', type: 'button', 'aria-pressed': 'false' }, s.name);
      b.append(el(doc, 'small', {}, s.condition));
      b.addEventListener('click', () => toggle(s.id, s.name));
      buttons.set(s.id, b);
      li.append(b);
      list.append(li);
    }
    const releaseAll = el(doc, 'button', { class: 'pb-btn', type: 'button' }, 'Release all');
    releaseAll.addEventListener('click', () => {
      for (const s of SPIRITS) release(s.id);
      refresh();
      announce('Every spirit released.');
    });
    const note = el(doc, 'p', { class: 'pb-muted' }, 'Rough simulations. They cannot replicate lived experience. ');
    const link = el(doc, 'a', { href: origin, target: '_blank', rel: 'noreferrer' }, 'Get the extension');
    link.append(el(doc, 'span', { class: 'pb-sr' }, ' (opens in a new tab)'));
    note.append(link, doc.createTextNode(' to exorcise what you find.'));
    body.append(levelText, meter, sentence, list, releaseAll, note);
    title.focus();
    try {
      const level = await current.audit();
      if (destroyed) return;
      setLevel(level);
      announce(levelSentence(level));
    } catch (err) {
      levelText.textContent = 'The audit failed';
      sentence.textContent = err instanceof Error ? err.message : String(err);
    }
  }

  function destroy(): void {
    if (destroyed) return;
    destroyed = true;
    for (const s of SPIRITS) release(s.id);
    possession?.destroy();
    possession = null;
    if (window.__possessedBookmarklet === api) delete window.__possessedBookmarklet;
  }

  close.addEventListener('click', destroy);
  panel.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !possession?.spirits.get('void')?.active) destroy();
  });

  const api = { toggle: destroy, destroy };
  window.__possessedBookmarklet = api;
  showNotice();
  return { destroy };
}

function currentScriptOrigin(): string {
  const src = (document.currentScript as HTMLScriptElement | null)?.src;
  try {
    return src ? new URL(src).origin : location.origin;
  } catch {
    return location.origin;
  }
}

if (typeof window !== 'undefined' && typeof document !== 'undefined') {
  if (window.__possessedBookmarklet) window.__possessedBookmarklet.toggle();
  else openPanel(document, currentScriptOrigin());
}
