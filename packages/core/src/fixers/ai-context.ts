/**
 * ai-context.ts — turns a DOM element into the plain request objects the AI
 * providers consume. All DOM reading for the AI layer happens here.
 */

import type { ElementRequest, ImageRequest, PreparedImage } from '../ai/types';

const HEADING = 'h1, h2, h3, h4, h5, h6, [role="heading"]';

function clean(s: string | null | undefined): string {
  return (s ?? '').replace(/\s+/g, ' ').trim();
}

const SKIP_TEXT = /^(SCRIPT|STYLE|NOSCRIPT|TEMPLATE|POSSESSED-ROOT)$/;

/** Text node contents in document order, skipping scripts/styles. */
function textParts(root: Node, out: string[], max: number): void {
  for (const child of Array.from(root.childNodes)) {
    if (out.length >= max) return;
    if (child.nodeType === 3) {
      const t = clean(child.textContent);
      if (t) out.push(t);
    } else if (child.nodeType === 1 && !SKIP_TEXT.test((child as Element).tagName)) {
      textParts(child, out, max);
    }
  }
}

/** Visible text with spaces between text nodes (textContent glues words together). */
function spacedText(root: Element, max = 600): string {
  const parts: string[] = [];
  textParts(root, parts, 200);
  return parts.join(' ').slice(0, max);
}

function firstText(root: Element): string | undefined {
  const parts: string[] = [];
  textParts(root, parts, 50);
  return parts.find((t) => t.length >= 3 && t.length <= 80);
}

/** The closest heading above the element: inside its containers first, then preceding ones. */
export function nearestHeading(el: Element): string | undefined {
  let node: Element | null = el;
  for (let depth = 0; node && depth < 8; depth++, node = node.parentElement) {
    const inside = node.querySelector(HEADING);
    if (inside && inside !== el) return clean(inside.textContent) || undefined;
    let sib = node.previousElementSibling;
    for (let i = 0; sib && i < 6; i++, sib = sib.previousElementSibling) {
      const h = sib.matches(HEADING) ? sib : sib.querySelector(HEADING);
      if (h) return clean(h.textContent) || undefined;
    }
  }
  return undefined;
}

/**
 * The nearest ancestor that has its own text, e.g. the product card around an
 * image link. Wrappers with no text (the link itself) are skipped. A live run
 * found that stopping at the first "product"-classed wrapper gave every product
 * image the section heading as alt text.
 */
function container(el: Element): Element | null {
  let node = el.parentElement;
  for (let depth = 0; node && depth < 6; depth++, node = node.parentElement) {
    if (node.tagName === 'BODY' || node.tagName === 'HTML') return null;
    if (firstText(node)) return node;
  }
  return null;
}

function contextString(parts: (string | undefined)[]): string {
  return parts.filter((p): p is string => !!p).join(' | ').slice(0, 600);
}

function present<T extends object>(obj: T): T {
  // Drop undefined keys so the result satisfies exactOptionalPropertyTypes.
  return Object.fromEntries(Object.entries(obj).filter(([, v]) => v !== undefined)) as T;
}

export function buildImageRequest(
  el: Element,
  prepare: (src: string) => Promise<PreparedImage | null>,
): ImageRequest {
  const doc = el.ownerDocument;
  const src = (el as HTMLImageElement).currentSrc || el.getAttribute('src') || el.getAttribute('href') || '';
  const absolute = src ? new URL(src, doc.baseURI).href : '';
  const rect = el.getBoundingClientRect();
  const linkOrButton = el.closest('a, button, [role="button"], [role="link"]');
  const figcaption = clean(el.closest('figure')?.querySelector('figcaption')?.textContent) || undefined;
  const heading = nearestHeading(el);
  const box = container(el);
  const nearbyText = box ? firstText(box) : undefined;

  let memo: Promise<PreparedImage | null> | null = null;

  return present({
    src: absolute,
    hhId: el.getAttribute('data-hh-id') ?? undefined,
    title: clean(el.getAttribute('title')) || undefined,
    width: rect.width > 0 ? rect.width : undefined,
    height: rect.height > 0 ? rect.height : undefined,
    inLinkOrButton: !!linkOrButton,
    figcaption,
    nearestHeading: heading,
    nearbyText,
    context: contextString([
      doc.title && `Page: ${doc.title}`,
      heading && `Heading: ${heading}`,
      figcaption && `Caption: ${figcaption}`,
      linkOrButton
        ? `Inside ${linkOrButton.tagName === 'A' ? 'link to ' + (linkOrButton.getAttribute('href') ?? '') : 'button'}`
        : undefined,
      box ? `Text: ${spacedText(box, 400)}` : undefined,
    ]),
    getImage: () => (memo ??= absolute ? prepare(absolute) : Promise.resolve(null)),
  }) as ImageRequest;
}

export function buildElementRequest(el: Element): ElementRequest {
  const doc = el.ownerDocument;
  const tag = el.tagName;
  const role =
    tag === 'A' || el.getAttribute('role') === 'link'
      ? 'link'
      : tag === 'BUTTON' || el.getAttribute('role') === 'button' ||
          (tag === 'INPUT' && /^(button|submit|reset|image)$/i.test((el as HTMLInputElement).type))
        ? 'button'
        : 'control';

  const describedBy = (el.getAttribute('aria-describedby') ?? '')
    .split(/\s+/)
    .map((id) => (id ? clean(doc.getElementById(id)?.textContent) : ''))
    .filter(Boolean)
    .join(' ');

  const dataHints = Array.from(el.attributes)
    .filter((a) => a.name.startsWith('data-'))
    .map((a) => a.value);

  const classHints = [el, ...Array.from(el.querySelectorAll('[class]'))]
    .flatMap((n) => Array.from(n.classList));

  const iconHints = [
    ...Array.from(el.querySelectorAll('svg title')).map((t) => clean(t.textContent)),
    ...Array.from(el.querySelectorAll('use')).map((u) => u.getAttribute('href') ?? u.getAttribute('xlink:href') ?? ''),
    ...Array.from(el.querySelectorAll('.material-icons, .material-symbols-outlined, [class*="material-symbols"]'))
      .map((m) => clean(m.textContent)),
  ].filter(Boolean);

  const heading = nearestHeading(el);
  const box = container(el);

  return present({
    role,
    html: el.outerHTML.slice(0, 1500),
    hhId: el.getAttribute('data-hh-id') ?? undefined,
    text: clean(el.textContent),
    title: clean(el.getAttribute('title')) || undefined,
    describedBy: describedBy || undefined,
    href: el.getAttribute('href') ?? undefined,
    dataHints,
    classHints,
    iconHints,
    context: contextString([
      doc.title && `Page: ${doc.title}`,
      heading && `Heading: ${heading}`,
      box ? `Text: ${spacedText(box, 400)}` : undefined,
    ]),
  }) as ElementRequest;
}
