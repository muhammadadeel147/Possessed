import { useEffect, useRef, useState } from 'react';
import type { SpiritId } from '@possessed/core';
import { lcgRng, scrambleText } from '@possessed/core';
import { SpiritGlyph } from '@possessed/console';
import { useReducedMotion } from './use-reduced-motion';

interface SpiritInfo {
  id: SpiritId;
  name: string;
  condition: string;
  barrier: string;
  note: string;
}

const NOTE_TAIL = 'This is a rough simulation. It cannot replicate lived experience.';

export const SPIRITS: SpiritInfo[] = [
  {
    id: 'fog',
    name: 'The Fog',
    condition: 'Low vision',
    barrier: 'Feeds on low-contrast text and faint grey labels.',
    note: 'Many people have reduced sharpness or contrast sensitivity, from cataracts, macular degeneration or simply age.',
  },
  {
    id: 'drain',
    name: 'The Drain',
    condition: 'Colour vision deficiency',
    barrier: 'Feeds on meaning carried by colour alone.',
    note: 'About 1 in 12 men and 1 in 200 women have a colour vision deficiency, most often red–green.',
  },
  {
    id: 'tunnel',
    name: 'The Tunnel',
    condition: 'Tunnel vision / glaucoma',
    barrier: 'Feeds on pages with no landmarks or skip links.',
    note: 'Glaucoma and retinitis pigmentosa can narrow the field of view, so people scan a page piece by piece.',
  },
  {
    id: 'scramble',
    name: 'The Scramble',
    condition: 'Dyslexia-like letter instability',
    barrier: 'Feeds on missing language tags and dense text.',
    note: 'Some people with dyslexia report letters that seem to swap or move. Experiences vary widely.',
  },
  {
    id: 'tremor',
    name: 'The Tremor',
    condition: 'Motor tremor',
    barrier: 'Doesn’t live in the hand. It lives in the 12-pixel button you shipped.',
    note: 'Essential tremor and Parkinson’s affect pointer precision. Larger targets and keyboard support help.',
  },
  {
    id: 'void',
    name: 'The Void',
    condition: 'Blindness / screen reader',
    barrier: 'Feeds on images without alt text and unlabelled buttons.',
    note: 'Screen reader users navigate by listening. When a page has no labels, this is all they get.',
  },
];

const SAMPLE = 'Free delivery on orders over $50. Returns accepted within thirty days.';

function ScrambledText({ active, reduced }: { active: boolean; reduced: boolean }) {
  const [text, setText] = useState(SAMPLE);
  useEffect(() => {
    if (!active) {
      setText(SAMPLE);
      return;
    }
    const rng = lcgRng(4821);
    setText(scrambleText(SAMPLE, rng, 0.9));
    if (reduced) return;
    // 450 ms per update: below the 2.5 Hz ceiling from accessibility-ethics.md.
    const timer = setInterval(() => setText(scrambleText(SAMPLE, rng, 0.9)), 450);
    return () => clearInterval(timer);
  }, [active, reduced]);
  return <>{text}</>;
}

function TremorCursor({ reduced }: { reduced: boolean }) {
  const dot = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const el = dot.current;
    if (!el) return;
    if (reduced) {
      el.style.transform = 'translate(14px, -9px)';
      return;
    }
    let frame = 0;
    const tick = (t: number) => {
      const s = t / 1000;
      const x = 9 * Math.sin(s * 2 * Math.PI * 4.3) + 6 * Math.sin(s * 2 * Math.PI * 6.1 + 1);
      const y = 8 * Math.sin(s * 2 * Math.PI * 5.2 + 2) + 5 * Math.sin(s * 2 * Math.PI * 6.7);
      el.style.transform = `translate(${x}px, ${y}px)`;
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [reduced]);
  return (
    <span
      ref={dot}
      className="pointer-events-none absolute left-[calc(100%-26px)] top-1/2 block h-3 w-3 -translate-y-1/2 rounded-full border-2 border-void bg-bone shadow"
    />
  );
}

/** The sample snippet each card applies its effect to. Decorative: the card text explains the effect. */
function Preview({ id, active, reduced }: { id: SpiritId; active: boolean; reduced: boolean }) {
  const style: React.CSSProperties = {};
  if (active && id === 'fog') style.filter = 'blur(2.4px) contrast(0.55) brightness(0.92)';
  if (active && id === 'drain') style.filter = 'url(#landing-protanopia)';
  return (
    <div className="relative mt-4 overflow-hidden rounded-lg bg-[#f9f5ef] p-4 text-[#2b2118]" aria-hidden="true">
      <div style={style} className="transition-[filter] duration-300 motion-reduce:transition-none">
        <p className="m-0 text-sm leading-relaxed">
          {id === 'scramble' ? <ScrambledText active={active} reduced={reduced} /> : SAMPLE}
        </p>
        <div className="mt-3 flex items-center gap-2">
          <span className="rounded bg-[#a93226] px-2 py-0.5 text-xs font-bold text-white">SALE</span>
          <span className="rounded bg-[#1d7a43] px-2 py-0.5 text-xs font-bold text-white">IN STOCK</span>
          <span className="ml-auto inline-flex h-3 w-3 items-center justify-center rounded-sm bg-[#2b2118]" />
        </div>
      </div>
      {active && id === 'tunnel' && (
        <div
          className="absolute inset-0"
          style={{ background: 'radial-gradient(circle at 50% 50%, transparent 38px, rgba(0,0,0,.97) 110px)' }}
        />
      )}
      {active && id === 'tremor' && <TremorCursor reduced={reduced} />}
      {active && id === 'void' && (
        <div className="absolute inset-0 flex items-center justify-center bg-black font-display text-2xl text-bone">“button”</div>
      )}
    </div>
  );
}

function SpiritCard({ spirit, reduced }: { spirit: SpiritInfo; reduced: boolean }) {
  const [hover, setHover] = useState(false);
  const [focus, setFocus] = useState(false);
  const [pinned, setPinned] = useState(false);
  const active = hover || focus || pinned;
  return (
    <li
      className={`rounded-2xl border bg-crypt p-5 transition-shadow duration-300 motion-reduce:transition-none ${
        active ? 'border-ectoplasm/70 shadow-[0_0_24px_rgba(124,255,178,0.25)]' : 'border-tomb'
      }`}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      onFocus={() => setFocus(true)}
      onBlur={() => setFocus(false)}
    >
      <div className="flex items-center gap-3">
        <span className="h-10 w-10 text-ectoplasm [&_svg]:h-10 [&_svg]:w-10">
          <SpiritGlyph id={spirit.id} />
        </span>
        <div>
          <h3 className="m-0 font-display text-2xl leading-tight">{spirit.name}</h3>
          <p className="m-0 text-fog text-sm">{spirit.condition}</p>
        </div>
      </div>
      <p className="mt-3 text-bone">{spirit.barrier}</p>
      <Preview id={spirit.id} active={active} reduced={reduced} />
      <button
        type="button"
        aria-pressed={pinned}
        onClick={() => setPinned((p) => !p)}
        className="mt-3 min-h-[36px] rounded-lg border border-[#3a3548] bg-tomb px-3 text-sm text-bone hover:border-ectoplasm"
      >
        Preview {spirit.name.replace('The ', 'the ')}
      </button>
      <p className="mt-3 text-fog text-sm">
        {spirit.note} {NOTE_TAIL}
      </p>
    </li>
  );
}

export function SpiritCards() {
  const reduced = useReducedMotion();
  return (
    <>
      {/* Protanopia matrix from spirits.md, for the Drain preview. */}
      <svg width="0" height="0" className="absolute" aria-hidden="true" focusable="false">
        <filter id="landing-protanopia">
          <feColorMatrix type="matrix" values=".567 .433 0 0 0  .558 .442 0 0 0  0 .242 .758 0 0  0 0 0 1 0" />
        </filter>
      </svg>
      <ul className="m-0 grid list-none gap-5 p-0 sm:grid-cols-2 lg:grid-cols-3">
        {SPIRITS.map((s) => (
          <SpiritCard key={s.id} spirit={s} reduced={reduced} />
        ))}
      </ul>
    </>
  );
}
