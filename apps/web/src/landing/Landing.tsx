import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { HeroVoid } from './HeroVoid';
import { SpiritCards } from './SpiritCards';
import { BookmarkletSection } from './Bookmarklet';
import { GRIMOIRE_EXCERPT } from './grimoire-excerpt';
import { SourceTag } from '../site/SourceTag';
import { usePageMeta, SITE_DESCRIPTION, SITE_TITLE } from '../site/meta';
import { useReducedMotion } from './use-reduced-motion';

export const REPO_URL = 'https://github.com/muhammadadeel147/Possessed';
export const RELEASE_URL = `${REPO_URL}/releases/latest`;
const KIRO_URL = `${REPO_URL}/tree/master/.kiro`;

function External({ href, children, className = '' }: { href: string; children: ReactNode; className?: string }) {
  return (
    <a href={href} target="_blank" rel="noreferrer" className={className}>
      {children}
      <span className="sr-only"> (opens in a new tab)</span>
    </a>
  );
}

const linkClass = 'text-spectre underline decoration-1 underline-offset-2 hover:text-bone';

/** Fades a block in when it scrolls into view. Static under reduced motion. */
function Reveal({ children, delay = 0 }: { children: ReactNode; delay?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || reduced || typeof IntersectionObserver === 'undefined') {
      setShown(true);
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setShown(true);
          io.disconnect();
        }
      },
      { rootMargin: '0px 0px -10% 0px' },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [reduced]);
  return (
    <div
      ref={ref}
      style={{ transitionDelay: `${delay}ms` }}
      className={`transition-[opacity,transform] duration-700 ease-[cubic-bezier(.2,.8,.2,1)] motion-reduce:transition-none ${
        shown ? 'translate-y-0 opacity-100' : 'translate-y-4 opacity-0'
      }`}
    >
      {children}
    </div>
  );
}

function Section({ id, title, kicker, children }: { id: string; title: string; kicker?: string; children: ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="mx-auto max-w-6xl scroll-mt-20 px-6 py-20">
      {kicker && <p className="m-0 text-sm uppercase tracking-widest text-fog">{kicker}</p>}
      <h2 id={`${id}-title`} className="mb-8 mt-1 font-display text-4xl leading-tight sm:text-5xl">
        {title}
      </h2>
      {children}
    </section>
  );
}

const RITUAL = [
  {
    title: 'Audit',
    body: 'axe-core checks the page against WCAG 2.2 A and AA. The violations become the Possession Level and set how strong each spirit is.',
  },
  {
    title: 'Fix',
    body: 'Rule-based fixers repair contrast, labels, language and target size. AI writes alt text and button names. Each fix is cleansed in place, and the page is re-audited after every batch.',
  },
  {
    title: 'Grimoire',
    body: 'Every fix is written down with its before and after markup, where it came from, and whether a person needs to review it. Export it as Markdown or JSON.',
  },
];

const TIERS = [
  {
    source: 'on-device' as const,
    title: 'On your machine first',
    body: 'Chrome’s built-in Gemini Nano writes alt text and names without the page leaving your computer.',
  },
  {
    source: 'cloud' as const,
    title: 'A free cloud fallback',
    body: 'When there is no on-device model, one small server function asks Groq’s free tier. In the extension this is off until you turn it on.',
  },
  {
    source: 'heuristic' as const,
    title: 'Honest heuristics',
    body: 'Offline, Possessed falls back to filenames, nearby text and icon hints, and flags every guess for review.',
  },
];

const KIRO = [
  { title: 'Staged plan', body: 'The build ran in twelve stages, each with its own goals, tests and definition of done.' },
  { title: 'Steering', body: 'Seven steering files fixed the stack, the design system, the spirit contract and the ethics rules.' },
  { title: 'Property-based tests', body: 'fast-check found real bugs in the contrast fixer, the Drain’s reversibility and undo.' },
  { title: 'MCP', body: 'The workspace configures the Playwright MCP server for driving a real browser.' },
];

export function Landing() {
  usePageMeta({ title: SITE_TITLE, description: SITE_DESCRIPTION });
  return (
    <div className="min-h-screen bg-void text-bone">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-crypt focus:px-4 focus:py-2"
      >
        Skip to content
      </a>
      <header className="sticky top-0 z-40 border-b border-tomb bg-void/95 backdrop-blur">
        <nav aria-label="Main" className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 gap-y-2 px-6 py-3">
          <Link to="/" className="font-display text-2xl text-bone no-underline">
            Possessed
          </Link>
          <ul className="m-0 ml-auto flex list-none flex-wrap gap-x-5 gap-y-1 p-0 text-sm">
            <li><a className="text-bone hover:text-ectoplasm" href="#spirits">Spirits</a></li>
            <li><a className="text-bone hover:text-ectoplasm" href="#exorcism">Exorcism</a></li>
            <li><a className="text-bone hover:text-ectoplasm" href="#ai">AI</a></li>
            <li><a className="text-bone hover:text-ectoplasm" href="#bookmarklet">Bookmarklet</a></li>
            <li><Link className="text-bone hover:text-ectoplasm" to="/seance">Séance demo</Link></li>
          </ul>
        </nav>
      </header>

      <main id="main" tabIndex={-1} className="focus:outline-none">
        <section aria-labelledby="hero-title" className="hero-grain relative overflow-hidden px-6 pb-20 pt-16">
          <div className="mx-auto max-w-6xl text-center">
            <h1 id="hero-title" className="m-0 font-display text-5xl leading-none sm:text-7xl">
              Possessed
            </h1>
            <p className="mx-auto mt-4 max-w-2xl text-lg text-fog">
              An accessibility tool that lets you feel the barriers on any web page, then exorcises them.
            </p>
            <div className="mt-10">
              <HeroVoid />
            </div>
            <div className="mt-6 flex flex-wrap justify-center gap-4">
              <Link
                to="/seance?tour"
                className="inline-flex min-h-[48px] items-center rounded-lg border-2 border-ectoplasm bg-ectoplasm px-6 text-lg font-semibold text-void no-underline hover:bg-transparent hover:text-ectoplasm"
              >
                Possess the demo store
              </Link>
              <External
                href={RELEASE_URL}
                className="inline-flex min-h-[48px] items-center rounded-lg border-2 border-ectoplasm px-6 text-lg font-semibold text-ectoplasm no-underline hover:bg-ectoplasm/10"
              >
                Get the extension
              </External>
              <External
                href={REPO_URL}
                className="inline-flex min-h-[48px] items-center rounded-lg border border-[#3a3548] bg-tomb px-6 text-lg text-bone no-underline hover:border-ectoplasm"
              >
                View on GitHub
              </External>
            </div>
          </div>
        </section>

        <Section id="spirits" kicker="Six simulations" title="Meet the spirits">
          <p className="mb-8 max-w-3xl text-lg">
            Each spirit personifies a design decision: a missing label, faint text, a tiny button. The barrier is the
            monster, never the person. Hover, focus or press Preview to feel one on a sample snippet.
          </p>
          <SpiritCards />
        </Section>

        <Section id="exorcism" kicker="Audit, fix, record" title="The Exorcism">
          <ol className="m-0 grid list-none gap-6 p-0 md:grid-cols-3">
            {RITUAL.map((step, i) => (
              <li key={step.title}>
                <Reveal delay={i * 120}>
                  <div className="h-full rounded-2xl border border-tomb bg-crypt p-6">
                    <p className="m-0 font-mono text-sm text-ectoplasm">0{i + 1}</p>
                    <h3 className="mb-2 mt-1 font-display text-3xl">{step.title}</h3>
                    <p className="m-0">{step.body}</p>
                  </div>
                </Reveal>
              </li>
            ))}
          </ol>
          <Reveal>
            <figure className="m-0 mt-10">
              <figcaption className="mb-3 text-fog">
                From a real Grimoire, exported as Markdown after exorcising Haunted Hollow.{' '}
                <Link className={linkClass} to="/grimoire/demo">
                  Read the whole Grimoire
                </Link>
              </figcaption>
              {/* Scrollable, so it must be reachable by keyboard (WCAG 2.1.1, axe scrollable-region-focusable). */}
              {/* eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex */}
              <pre className="max-h-[420px] overflow-auto rounded-2xl border border-tomb bg-crypt p-5 font-mono text-[13px] leading-6 text-bone" tabIndex={0} aria-label="Grimoire excerpt">
                {GRIMOIRE_EXCERPT}
              </pre>
            </figure>
          </Reveal>
        </Section>

        <Section id="ai" kicker="$0 to run" title="AI that costs nothing and stays on your machine">
          <ol className="m-0 grid list-none gap-6 p-0 md:grid-cols-3">
            {TIERS.map((t, i) => (
              <li key={t.source} className="rounded-2xl border border-tomb bg-crypt p-6">
                <p className="m-0 flex items-center gap-2 text-sm text-fog">
                  Tier {i + 1} <SourceTag source={t.source} />
                </p>
                <h3 className="mb-2 mt-2 text-xl font-semibold">{t.title}</h3>
                <p className="m-0">{t.body}</p>
              </li>
            ))}
          </ol>
          <p className="mt-6 max-w-3xl text-fog">
            Haunted Hollow also ships reviewed answers (<SourceTag source="prebaked" />), so the demo works with no network
            at all. Every AI answer is labelled with its source and flagged for human review.
          </p>
        </Section>

        <Section id="bookmarklet" kicker="No install" title="The bookmarklet">
          <BookmarkletSection />
        </Section>

        <Section id="kiro" kicker="How it was made" title="Built with Kiro">
          <ul className="m-0 grid list-none gap-4 p-0 sm:grid-cols-2 lg:grid-cols-4">
            {KIRO.map((k) => (
              <li key={k.title} className="rounded-2xl border border-tomb bg-crypt p-5">
                <h3 className="mb-1 mt-0 text-lg font-semibold">{k.title}</h3>
                <p className="m-0 text-sm">{k.body}</p>
              </li>
            ))}
          </ul>
          <p className="mt-6">
            <External href={KIRO_URL} className={linkClass}>
              Read the .kiro folder on GitHub
            </External>
          </p>
        </Section>

        <Section id="ethics" kicker="Our rules" title="The barrier is the monster">
          <div className="max-w-3xl space-y-4 text-lg">
            <p className="m-0">
              Possessed never portrays disabled people as ghosts or curses. The spirits are inaccessible design: faint
              text, missing alt text, unlabelled buttons, 12-pixel targets. Each simulation is rough and cannot replicate
              lived experience.
            </p>
            <p className="m-0">
              Automated tools find only some accessibility problems. A Possession Level of 0% means the automated checks
              found nothing, not that a page is accessible. Test with real assistive technology, and with disabled people.
            </p>
            <p className="m-0">
              Possessed itself aims for WCAG 2.2 AA, with AAA contrast for body text, full keyboard support, reduced
              motion and nothing that flashes.
            </p>
          </div>
        </Section>
      </main>

      <footer className="border-t border-tomb">
        <div className="mx-auto grid max-w-6xl gap-6 px-6 py-10 text-sm sm:grid-cols-3">
          <div>
            <p className="m-0 font-display text-2xl">Possessed</p>
            <p className="m-0 mt-1 text-fog">Built for Kiroween 2026. MIT licensed.</p>
          </div>
          <div>
            <h2 className="m-0 mb-2 text-base font-semibold">Learn more</h2>
            <ul className="m-0 list-none space-y-1 p-0">
              <li><External className={linkClass} href="https://www.w3.org/WAI/fundamentals/accessibility-intro/">Introduction to web accessibility (W3C WAI)</External></li>
              <li><External className={linkClass} href="https://www.w3.org/WAI/people-use-web/">How people with disabilities use the web</External></li>
              <li><External className={linkClass} href="https://www.w3.org/WAI/WCAG22/quickref/">WCAG 2.2 quick reference</External></li>
            </ul>
          </div>
          <div>
            <h2 className="m-0 mb-2 text-base font-semibold">Project</h2>
            <ul className="m-0 list-none space-y-1 p-0">
              <li><External className={linkClass} href={REPO_URL}>Source on GitHub</External></li>
              <li><External className={linkClass} href={`${REPO_URL}/blob/master/LICENSE`}>MIT License</External></li>
              <li><Link className={linkClass} to="/grimoire/demo">Sample Grimoire</Link></li>
              <li>Accessibility engine: <External className={linkClass} href="https://github.com/dequelabs/axe-core">axe-core</External></li>
            </ul>
          </div>
        </div>
      </footer>
    </div>
  );
}
