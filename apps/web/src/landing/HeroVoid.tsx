import { useEffect, useRef, useState } from 'react';

/**
 * The hero: a black panel over a mini product card. Pressing the button reads
 * the card the way a screen reader hears it, with captions, then lifts the
 * black and shows the tagline. Sound only ever starts from that button press.
 */

export const BROKEN_READING = ['button', 'button', 'IMG_9154.jpg, image', 'link'];
export const CLEANSED_READING = [
  'Add Black Amber Candle to wishlist, button',
  'Add Black Amber Pillar Candle to basket, button',
  'Black Amber Pillar Candle, image',
  'Black Amber Pillar Candle, link',
];

type Phase = 'idle' | 'broken' | 'revealed' | 'cleansed';
/** Every caption stays up at least this long, so it can be read even when the speech is short. */
export const MIN_CAPTION_MS = 1200;

function speak(text: string, onEnd: () => void): () => void {
  let finished = false;
  let spoken = false;
  let shown = false;
  const done = () => {
    if (finished) return;
    finished = true;
    onEnd();
  };
  const maybeDone = () => {
    if (spoken && shown) done();
  };
  const minimum = setTimeout(() => {
    shown = true;
    maybeDone();
  }, MIN_CAPTION_MS);
  // A timer backs up the 'end' event, which some voices never fire.
  const fallback = setTimeout(done, Math.max(MIN_CAPTION_MS, text.length * 85 + 600) + 400);
  if (typeof speechSynthesis !== 'undefined' && typeof SpeechSynthesisUtterance !== 'undefined') {
    const u = new SpeechSynthesisUtterance(text);
    u.rate = 1.15;
    u.pitch = 0.9;
    u.lang = 'en';
    u.onend = () => {
      spoken = true;
      maybeDone();
    };
    speechSynthesis.cancel();
    speechSynthesis.speak(u);
  } else {
    spoken = true;
  }
  return () => {
    finished = true;
    clearTimeout(minimum);
    clearTimeout(fallback);
    if (typeof speechSynthesis !== 'undefined') speechSynthesis.cancel();
  };
}

export function HeroVoid() {
  const [phase, setPhase] = useState<Phase>('idle');
  const [lines, setLines] = useState<string[] | null>(null);
  const [index, setIndex] = useState(-1);
  const stopRef = useRef<(() => void) | null>(null);

  useEffect(() => () => stopRef.current?.(), []);

  useEffect(() => {
    if (!lines) return;
    if (index >= lines.length) {
      setLines(null);
      setPhase((p) => (p === 'broken' ? 'revealed' : p));
      return;
    }
    stopRef.current = speak(lines[index]!, () => setIndex((i) => i + 1));
    return () => stopRef.current?.();
  }, [lines, index]);

  const play = (reading: string[], next: Phase) => {
    stopRef.current?.();
    setPhase(next);
    setIndex(0);
    setLines(reading);
  };

  const stop = () => {
    stopRef.current?.();
    setLines(null);
    setPhase((p) => (p === 'broken' ? 'revealed' : p));
  };

  const playing = lines !== null;
  const caption = playing ? lines[index] ?? '' : '';
  const dark = phase === 'idle' || phase === 'broken';
  const showTagline = phase === 'revealed' || phase === 'cleansed';

  return (
    <div className="mx-auto w-full max-w-3xl">
      <div
        className="relative overflow-hidden rounded-2xl border border-tomb bg-black"
        style={{ minHeight: 300 }}
      >
        {/* The product card the screen reader is reading. */}
        <div
          className={`grid gap-4 p-6 sm:grid-cols-[200px_1fr] transition-opacity duration-700 motion-reduce:transition-none ${dark ? 'opacity-0' : 'opacity-100'}`}
          aria-hidden={dark}
        >
          <img
            src="/haunted-hollow/images/IMG_9154.jpg.svg"
            alt={phase === 'cleansed' ? 'Black Amber Pillar Candle' : ''}
            width={200}
            height={133}
            className="h-auto w-full rounded-lg"
          />
          <div className="flex flex-col justify-center gap-2 text-left">
            <p className="font-display text-2xl text-bone">Black Amber Pillar Candle</p>
            <p className="text-candle">$34.00</p>
            <ul className="m-0 grid list-none gap-1 p-0 font-mono text-sm">
              {(phase === 'cleansed' ? CLEANSED_READING : BROKEN_READING).map((line, i) => (
                <li key={i} className={phase === 'cleansed' ? 'text-ectoplasm' : 'text-[#ff9aa9]'}>
                  “{line}”
                </li>
              ))}
            </ul>
            <p className="text-fog text-sm">
              {phase === 'cleansed'
                ? 'After the exorcism: every control says what it does.'
                : 'What the screen reader said, element by element.'}
            </p>
          </div>
        </div>

        {/* The Void: captions on black while the reading plays. */}
        <div
          className={`absolute inset-0 flex flex-col items-center justify-center gap-6 px-6 text-center transition-opacity duration-700 motion-reduce:transition-none ${
            dark || playing ? 'opacity-100' : 'pointer-events-none opacity-0'
          } ${playing && phase === 'cleansed' ? 'bg-black/90' : 'bg-black'}`}
        >
          <p className="min-h-[2.5em] max-w-xl font-display text-3xl leading-snug text-bone sm:text-4xl" aria-hidden={playing} data-testid="hero-caption">
            {caption || (phase === 'idle' ? 'This is a product card. Close your eyes, or just listen.' : '')}
          </p>
          {phase === 'idle' && (
            <button
              type="button"
              onClick={() => play(BROKEN_READING, 'broken')}
              className="min-h-[48px] rounded-lg border-2 border-ectoplasm px-6 text-lg font-semibold text-ectoplasm hover:bg-ectoplasm/10"
            >
              <span aria-hidden="true">▶ </span>Hear what a screen reader hears
            </button>
          )}
          {playing && (
            <button type="button" onClick={stop} className="min-h-[44px] rounded-lg border border-[#3a3548] bg-tomb px-5 text-bone">
              Stop
            </button>
          )}
        </div>
      </div>

      {/* Captions for assistive technology and for people who cannot hear the voice. */}
      <p className="sr-only" aria-live="polite">
        {caption}
      </p>

      <div
        className={`mt-6 text-center transition-opacity duration-1000 motion-reduce:transition-none ${showTagline ? 'opacity-100' : 'opacity-0'}`}
        aria-hidden={!showTagline}
      >
        <p className="font-display text-3xl leading-tight text-bone sm:text-5xl">
          Your website is haunted by the barriers you built.
        </p>
        {phase === 'revealed' && (
          <button
            type="button"
            onClick={() => play(CLEANSED_READING, 'cleansed')}
            className="mt-6 min-h-[44px] rounded-lg border border-[#3a3548] bg-tomb px-5 text-bone hover:border-ectoplasm"
          >
            <span aria-hidden="true">▶ </span>Hear it after the exorcism
          </button>
        )}
      </div>
    </div>
  );
}
