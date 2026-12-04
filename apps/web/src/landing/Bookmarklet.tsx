import { useEffect, useRef, useState } from 'react';

/** The javascript: URL that loads public/bookmarklet.js from this site. */
export function bookmarkletCode(origin: string): string {
  const src = JSON.stringify(`${origin}/bookmarklet.js`);
  return (
    'javascript:(()=>{if(window.__possessedBookmarklet){window.__possessedBookmarklet.toggle();return}' +
    `const s=document.createElement('script');s.src=${src};` +
    "s.onerror=()=>alert('This site blocks Possessed with its Content Security Policy. Try the Possessed extension instead.');" +
    'document.documentElement.appendChild(s)})()'
  );
}

export function BookmarkletSection() {
  const link = useRef<HTMLAnchorElement>(null);
  const [copied, setCopied] = useState('');
  const code = bookmarkletCode(typeof location === 'undefined' ? '' : location.origin);

  // React warns about javascript: URLs in JSX, so the href is set directly.
  useEffect(() => {
    link.current?.setAttribute('href', code);
  }, [code]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied('Bookmarklet code copied. Create a bookmark and paste it as the address.');
    } catch {
      setCopied('Copying failed. Drag the button to your bookmarks bar instead.');
    }
  };

  return (
    <div className="grid gap-6 md:grid-cols-[1fr_auto] md:items-center">
      <div>
        <p className="text-bone">
          Drag the candle to your bookmarks bar. On any page, click it to summon the spirits, run an audit and see the
          Possession Level. It has no AI and no exorcism; for fixes, use the extension.
        </p>
        <p className="text-fog text-sm">
          Sites with a strict Content Security Policy block bookmarklets. The extension works there.
        </p>
        <p className="sr-only" role="status">
          {copied}
        </p>
        {copied && <p className="text-ectoplasm text-sm" aria-hidden="true">{copied}</p>}
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <a
          ref={link}
          href="#bookmarklet"
          draggable
          onClick={(e) => {
            // Clicking here would possess this page; dragging is what we want.
            e.preventDefault();
            setCopied('Drag this button to your bookmarks bar, or copy the code.');
          }}
          className="inline-flex min-h-[48px] cursor-grab items-center gap-2 rounded-lg border-2 border-candle px-5 text-lg font-semibold text-candle no-underline"
        >
          <span aria-hidden="true">🕯️</span> Possess
        </a>
        <button
          type="button"
          onClick={() => void copy()}
          className="min-h-[48px] rounded-lg border border-[#3a3548] bg-tomb px-4 text-bone hover:border-ectoplasm"
        >
          Copy bookmarklet code
        </button>
      </div>
    </div>
  );
}
