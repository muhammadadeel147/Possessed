/**
 * a11y-tree.ts — builds a linear reading-order list of virtual nodes
 * from the DOM, the same way a screen reader would traverse a page.
 *
 * Uses dom-accessibility-api for role/name computation.
 */

import { computeAccessibleName } from 'dom-accessibility-api';

export type VirtualNodeKind =
  | 'landmark'
  | 'heading'
  | 'link'
  | 'button'
  | 'control'
  | 'image'
  | 'list'
  | 'text';

export interface VirtualNode {
  el: Element;
  role: string;
  name: string;
  kind: VirtualNodeKind;
  level?: number;        // heading level 1–6
  state?: string;        // e.g. "checked", "expanded"
  focusable: boolean;
  unnamed: boolean;      // true when an interactive element or image has no real name
}

// ── Helpers ────────────────────────────────────────────────────────────────

const LANDMARK_ROLES = new Set([
  'banner', 'navigation', 'main', 'complementary', 'contentinfo',
  'form', 'search', 'region',
]);

const HEADING_TAGS = new Map([
  ['H1', 1], ['H2', 2], ['H3', 3], ['H4', 4], ['H5', 5], ['H6', 6],
]);

const INTERACTIVE_ROLES = new Set([
  'button', 'link', 'checkbox', 'radio', 'textbox', 'combobox',
  'listbox', 'menuitem', 'menuitemcheckbox', 'menuitemradio',
  'option', 'searchbox', 'slider', 'spinbutton', 'switch', 'tab',
  'treeitem',
]);

/** Returns true when an element is hidden from the accessibility tree. */
function isHidden(el: Element): boolean {
  if (!(el instanceof HTMLElement)) return false;
  if (el.hasAttribute('hidden')) return true;
  if (el.getAttribute('aria-hidden') === 'true') return true;
  const style = getComputedStyle(el);
  if (style.display === 'none') return true;
  if (style.visibility === 'hidden') return true;
  return false;
}

/** Climbs ancestors to check if any ancestor is hidden. */
function isHiddenOrDescendantOf(el: Element): boolean {
  let node: Element | null = el;
  while (node) {
    if (isHidden(node)) return true;
    node = node.parentElement;
  }
  return false;
}

function isFocusable(el: Element): boolean {
  const tag = el.tagName;
  if (el.hasAttribute('tabindex') && Number(el.getAttribute('tabindex')) >= 0) return true;
  if (['A', 'BUTTON', 'INPUT', 'SELECT', 'TEXTAREA'].includes(tag)) {
    return !(el as HTMLElement).hasAttribute('disabled');
  }
  return false;
}

function getRole(el: Element): string {
  const explicit = el.getAttribute('role');
  if (explicit) return explicit.trim().split(/\s+/)[0] ?? '';

  const tag = el.tagName;
  if (HEADING_TAGS.has(tag)) return 'heading';
  if (tag === 'A' && el.hasAttribute('href')) return 'link';
  if (tag === 'BUTTON') return 'button';
  if (tag === 'INPUT') {
    const type = (el as HTMLInputElement).type.toLowerCase();
    if (type === 'checkbox') return 'checkbox';
    if (type === 'radio') return 'radio';
    if (type === 'button' || type === 'submit' || type === 'reset') return 'button';
    if (type === 'image') return 'button';
    return 'textbox';
  }
  if (tag === 'SELECT') return 'combobox';
  if (tag === 'TEXTAREA') return 'textbox';
  if (tag === 'IMG') return 'img';
  if (tag === 'NAV') return 'navigation';
  if (tag === 'MAIN') return 'main';
  if (tag === 'HEADER') return 'banner';
  if (tag === 'FOOTER') return 'contentinfo';
  if (tag === 'ASIDE') return 'complementary';
  if (tag === 'FORM') return 'form';
  if (tag === 'SECTION' && el.hasAttribute('aria-label')) return 'region';
  if (tag === 'UL' || tag === 'OL') return 'list';
  if (tag === 'LI') return 'listitem';
  return '';
}

function getState(el: Element): string | undefined {
  if (el.getAttribute('aria-checked') === 'true') return 'checked';
  if (el.getAttribute('aria-pressed') === 'true') return 'pressed';
  if (el.getAttribute('aria-expanded') === 'true') return 'expanded';
  if ((el as HTMLInputElement).checked) return 'checked';
  if (el.getAttribute('aria-required') === 'true' || (el as HTMLInputElement).required) return 'required';
  return undefined;
}

/** Strips the query string and decodes a filename from a URL. */
function filenameFromSrc(src: string): string {
  try {
    const url = new URL(src, 'https://x');
    const pathname = url.pathname;
    const filename = pathname.split('/').pop() ?? src;
    return decodeURIComponent(filename);
  } catch {
    return src;
  }
}

/** Extract accessible name, with image-filename fallback. */
function getName(el: Element, role: string): { name: string; unnamed: boolean } {
  // Images with no alt attribute fall back to filename
  if (role === 'img') {
    const alt = el.getAttribute('alt');
    if (alt === null) {
      // No alt attribute — screen readers announce the filename
      const src = el.getAttribute('src') ?? '';
      return { name: filenameFromSrc(src), unnamed: true };
    }
    if (alt === '') {
      // Decorative — skip (handled by caller)
      return { name: '', unnamed: false };
    }
    return { name: alt, unnamed: false };
  }

  const computed = computeAccessibleName(el as HTMLElement);
  if (computed.trim()) return { name: computed.trim(), unnamed: false };

  // Interactive elements with no name are "unnamed"
  if (INTERACTIVE_ROLES.has(role) || role === 'link' || role === 'button') {
    return { name: '', unnamed: true };
  }

  return { name: '', unnamed: false };
}

// ── Main function ──────────────────────────────────────────────────────────

/**
 * buildReadingOrder — returns a flat list of VirtualNodes in document order,
 * filtered to elements a screen reader would announce.
 */
export function buildReadingOrder(doc: Document): VirtualNode[] {
  const nodes: VirtualNode[] = [];
  const possessed = doc.querySelector('possessed-root');

  function walk(root: Element) {
    for (const el of Array.from(root.children)) {
      // Skip the possessed host entirely
      if (el === possessed) continue;
      if (el.tagName === 'POSSESSED-ROOT') continue;

      if (isHiddenOrDescendantOf(el)) continue;

      const role = getRole(el);

      // ── Landmarks ──────────────────────────────────────────────
      if (LANDMARK_ROLES.has(role)) {
        const { name, unnamed } = getName(el, role);
        nodes.push({
          el, role, name: name || `${role} landmark`,
          kind: 'landmark', focusable: isFocusable(el), unnamed,
        });
        walk(el);
        continue;
      }

      // ── Headings ───────────────────────────────────────────────
      if (role === 'heading') {
        const level = HEADING_TAGS.get(el.tagName) ?? 1;
        const { name } = getName(el, role);
        if (name) {
          nodes.push({
            el, role, name, kind: 'heading', level,
            focusable: isFocusable(el), unnamed: false,
          });
        }
        walk(el);
        continue;
      }

      // ── Images ─────────────────────────────────────────────────
      if (role === 'img') {
        const alt = el.getAttribute('alt');
        if (alt === '') { walk(el); continue; } // decorative — skip
        const { name, unnamed } = getName(el, role);
        nodes.push({
          el, role, name, kind: 'image',
          focusable: isFocusable(el), unnamed,
        });
        continue; // images have no children to walk
      }

      // ── Links ──────────────────────────────────────────────────
      if (role === 'link') {
        const { name, unnamed } = getName(el, role);
        nodes.push({
          el, role, name, kind: 'link',
          focusable: true, unnamed,
        });
        // Don't walk children — the link text is part of its name
        continue;
      }

      // ── Buttons ────────────────────────────────────────────────
      if (role === 'button') {
        const { name, unnamed } = getName(el, role);
        const st = getState(el);
        nodes.push({
          el, role, name, kind: 'button',
          focusable: true, unnamed,
          ...(st !== undefined ? { state: st } : {}),
        });
        continue;
      }

      // ── Form controls ──────────────────────────────────────────
      if (['textbox', 'checkbox', 'radio', 'combobox', 'searchbox', 'slider', 'spinbutton', 'switch'].includes(role)) {
        const { name, unnamed } = getName(el, role);
        const st = getState(el);
        nodes.push({
          el, role, name, kind: 'control',
          focusable: isFocusable(el), unnamed,
          ...(st !== undefined ? { state: st } : {}),
        });
        continue;
      }

      // ── Lists ──────────────────────────────────────────────────
      if (role === 'list') {
        const itemCount = Array.from(el.children).filter(
          (child) => child.tagName === 'LI' || child.getAttribute('role') === 'listitem',
        ).length;
        nodes.push({
          el, role: 'list',
          name: `list, ${itemCount} item${itemCount !== 1 ? 's' : ''}`,
          kind: 'list', focusable: false, unnamed: false,
        });
        walk(el);
        continue;
      }

      // ── Text blocks ────────────────────────────────────────────
      // Collect direct text content of block elements
      const blockTags = new Set(['P', 'DIV', 'ARTICLE', 'SECTION', 'TD', 'TH', 'BLOCKQUOTE', 'FIGCAPTION', 'CAPTION']);
      if (blockTags.has(el.tagName)) {
        const text = getDirectText(el).trim();
        if (text.length > 0) {
          // Split at sentence boundaries, max 300 chars per block
          const chunks = splitText(text, 300);
          for (const chunk of chunks) {
            nodes.push({
              el, role: 'text', name: chunk,
              kind: 'text', focusable: false, unnamed: false,
            });
          }
        }
        walk(el);
        continue;
      }

      // Recurse into everything else
      walk(el);
    }
  }

  walk(doc.body ?? doc.documentElement);
  return nodes;
}

/** Get text content only from direct text nodes (not deep children). */
function getDirectText(el: Element): string {
  let text = '';
  for (const node of Array.from(el.childNodes)) {
    if (node.nodeType === Node.TEXT_NODE) {
      text += node.textContent ?? '';
    }
  }
  return text;
}

/** Split long text into chunks at sentence boundaries, max `maxLen` chars. */
function splitText(text: string, maxLen: number): string[] {
  if (text.length <= maxLen) return [text];
  const sentences = text.match(/[^.!?]+[.!?]*/g) ?? [text];
  const chunks: string[] = [];
  let current = '';
  for (const s of sentences) {
    if ((current + s).length > maxLen && current) {
      chunks.push(current.trim());
      current = s;
    } else {
      current += s;
    }
  }
  if (current.trim()) chunks.push(current.trim());
  return chunks;
}
