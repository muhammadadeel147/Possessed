import { useEffect } from 'react';

export const SITE_TITLE = 'POSSESSED — Your website is haunted by the barriers you built.';
export const SITE_DESCRIPTION =
  'Possessed lets developers feel the accessibility barriers on any web page through six simulations, then audits, fixes and reports them.';

function setMeta(selector: string, attr: 'name' | 'property', key: string, value: string): void {
  let el = document.head.querySelector<HTMLMetaElement>(selector);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.content = value;
}

/** Per-route title and description (the static defaults live in index.html). */
export function usePageMeta({ title, description }: { title: string; description: string }): void {
  useEffect(() => {
    const previous = document.title;
    document.title = title;
    setMeta('meta[name="description"]', 'name', 'description', description);
    setMeta('meta[property="og:title"]', 'property', 'og:title', title);
    setMeta('meta[property="og:description"]', 'property', 'og:description', description);
    return () => {
      document.title = previous;
    };
  }, [title, description]);
}
