import type { SpiritId } from '@possessed/core';

/** Original spirit glyphs (not emoji). Decorative: the card text names the spirit. */
const PATHS: Record<SpiritId, JSX.Element> = {
  fog: (
    <g fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
      <path d="M5 11c3-3 6 3 9 0s6 3 9 0 4 2 4 2" opacity="0.5" />
      <path d="M5 17c3-3 6 3 9 0s6 3 9 0 4 2 4 2" />
      <path d="M5 23c3-3 6 3 9 0s6 3 9 0 4 2 4 2" opacity="0.7" />
    </g>
  ),
  drain: (
    <g fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M16 4c5 7 8 11 8 15a8 8 0 0 1-16 0c0-4 3-8 8-15z" />
      <path d="M8.3 20h15.4a8 8 0 0 1-15.4 0z" fill="currentColor" opacity="0.45" stroke="none" />
    </g>
  ),
  tunnel: (
    <g fill="none" stroke="currentColor" strokeWidth="2">
      <circle cx="16" cy="16" r="12" opacity="0.35" />
      <circle cx="16" cy="16" r="7.5" opacity="0.65" />
      <circle cx="16" cy="16" r="3" fill="currentColor" />
    </g>
  ),
  scramble: (
    <g fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M6 10h4l12 12h4" />
      <path d="M6 22h4l12-12h4" />
      <path d="M23 7l3 3-3 3M23 19l3 3-3 3" />
    </g>
  ),
  tremor: (
    <g fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round">
      <path d="M11 5v16l4.5-4.5 3 6.5 2.5-1.2-3-6.3H24z" />
      <path d="M5 9l2 1-2 1M27 21l-2 1 2 1" strokeLinecap="round" opacity="0.7" />
    </g>
  ),
  void: (
    <g fill="none" stroke="currentColor" strokeWidth="2">
      <circle cx="16" cy="16" r="11" />
      <circle cx="16" cy="16" r="7" fill="currentColor" opacity="0.85" />
      <path d="M16 1v3M16 28v3M1 16h3M28 16h3" strokeLinecap="round" opacity="0.5" />
    </g>
  ),
};

export function SpiritGlyph({ id }: { id: SpiritId }) {
  return (
    <svg className="sc-glyph" viewBox="0 0 32 32" aria-hidden="true" focusable="false">
      {PATHS[id]}
    </svg>
  );
}

export function GearIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" strokeWidth="2">
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" />
    </svg>
  );
}
