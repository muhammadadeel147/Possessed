import { useEffect, useRef } from 'react';

/**
 * A ring drawn around a console element. Pure decoration (aria-hidden): the
 * tour text says the same thing in words. Follows the target with rAF.
 */
export function CoachMark({ selector, root }: { selector: string | null; root: HTMLElement | null }) {
  const ring = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ring.current;
    if (!el || !selector || !root) return;
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    root.querySelector(selector)?.scrollIntoView({ block: 'nearest', behavior: reduce ? 'auto' : 'smooth' });
    let frame = 0;
    let last = '';
    const tick = () => {
      const target = root.querySelector(selector);
      const r = target?.getBoundingClientRect();
      const key = r && r.width > 0 ? `${r.left},${r.top},${r.width},${r.height}` : '';
      if (key !== last) {
        last = key;
        if (r && key) {
          el.style.display = 'block';
          el.style.transform = `translate(${r.left - 6}px, ${r.top - 6}px)`;
          el.style.width = `${r.width + 12}px`;
          el.style.height = `${r.height + 12}px`;
        } else {
          el.style.display = 'none';
        }
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [selector, root]);

  return <div ref={ring} className="ss-coach" aria-hidden="true" style={{ display: 'none' }} />;
}
