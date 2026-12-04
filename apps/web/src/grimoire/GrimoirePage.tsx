import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { DISCLAIMER, exportJson, exportMarkdown, htmlDiff, ZERO_LEVEL_MESSAGE } from '@possessed/core';
import type { FixSource, Grimoire, GrimoireFix, Impact } from '@possessed/core';
import { usePageMeta } from '../site/meta';
import { SourceTag } from '../site/SourceTag';

type Load = { status: 'loading' } | { status: 'missing' } | { status: 'error'; message: string } | { status: 'ready'; grimoire: Grimoire };

const IMPACT_STYLE: Record<Impact, { label: string; className: string; sigil: string }> = {
  critical: { label: 'Critical', className: 'text-[#ff6b81] border-[#ff6b81]', sigil: '◆' },
  serious: { label: 'Serious', className: 'text-candle border-candle', sigil: '▲' },
  moderate: { label: 'Moderate', className: 'text-spectre border-spectre', sigil: '●' },
  minor: { label: 'Minor', className: 'text-fog border-fog', sigil: '○' },
};

const SOURCES: FixSource[] = ['rule', 'prebaked', 'on-device', 'cloud', 'heuristic'];

function ImpactTag({ impact }: { impact: Impact }) {
  const s = IMPACT_STYLE[impact];
  return (
    <span className={`inline-flex items-center gap-1 rounded border px-2 text-xs font-semibold ${s.className}`}>
      <span aria-hidden="true">{s.sigil}</span>
      {s.label}
    </span>
  );
}

function Diff({ before, after }: { before: string; after: string }) {
  const diff = htmlDiff(before, after);
  if (!diff) return <p className="text-fog">No markup change (the fix changed a style or property).</p>;
  const lines = diff.split('\n').filter((l) => !l.startsWith('---') && !l.startsWith('+++') && !l.startsWith('Index:'));
  return (
    <pre className="overflow-x-auto rounded-lg bg-void p-3 font-mono text-[13px] leading-6" aria-label="Before and after diff">
      {lines.map((line, i) => {
        const added = line.startsWith('+');
        const removed = line.startsWith('-');
        const hunk = line.startsWith('@@');
        return (
          <span
            key={i}
            className={`block ${added ? 'bg-[#0f2a1d] text-ectoplasm' : removed ? 'bg-[#2a1018] text-[#ff9aa9]' : hunk ? 'text-fog' : 'text-bone'}`}
          >
            {added && <span className="sr-only">Added: </span>}
            {removed && <span className="sr-only">Removed: </span>}
            {line}
          </span>
        );
      })}
    </pre>
  );
}

function FixRow({ fix, n }: { fix: GrimoireFix; n: number }) {
  return (
    <li className="rounded-xl border border-tomb bg-crypt">
      <details className="group">
        <summary className="flex cursor-pointer list-none flex-wrap items-center gap-x-3 gap-y-2 p-4 [&::-webkit-details-marker]:hidden">
          <span className="text-fog font-mono text-sm" aria-hidden="true">
            {String(n).padStart(2, '0')}
          </span>
          <ImpactTag impact={fix.impact} />
          <code className="font-mono text-sm text-bone">{fix.ruleId}</code>
          <span className="min-w-0 flex-1 truncate font-mono text-sm text-fog">{fix.selector}</span>
          <SourceTag source={fix.source} />
          {fix.needsReview && (
            <span className="rounded border border-candle px-2 text-xs font-semibold text-candle">needs review</span>
          )}
          <span className="text-fog transition-transform group-open:rotate-90 motion-reduce:transition-none" aria-hidden="true">
            ›
          </span>
        </summary>
        <div className="space-y-3 border-t border-tomb p-4">
          {fix.note && <p className="text-bone">{fix.note}</p>}
          <p className="text-fog text-sm">
            {fix.description}
            {fix.wcag.length > 0 && <> · WCAG {fix.wcag.join(', ')}</>} ·{' '}
            <a className="text-spectre underline hover:text-bone" href={fix.helpUrl} target="_blank" rel="noreferrer">
              Rule details<span className="sr-only"> for {fix.ruleId} (opens in a new tab)</span>
            </a>
          </p>
          <Diff before={fix.before} after={fix.after} />
        </div>
      </details>
    </li>
  );
}

function download(name: string, type: string, text: string): void {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function GrimoireView({ grimoire }: { grimoire: Grimoire }) {
  const sources = useMemo(() => SOURCES.filter((s) => grimoire.stats.bySource[s] > 0), [grimoire]);
  const wcagUnresolved = grimoire.unresolved.filter((u) => !u.lesserHaunting);
  const lesser = grimoire.unresolved.filter((u) => u.lesserHaunting);
  return (
    <>
      <section aria-labelledby="gr-summary" className="grid gap-4 sm:grid-cols-3">
        <h2 id="gr-summary" className="sr-only">Summary</h2>
        <div className="rounded-xl border border-tomb bg-crypt p-5">
          <p className="text-fog text-sm">Possession Level</p>
          <p className="text-3xl font-semibold">
            <span className="text-[#ff6b81]">{grimoire.levelBefore}%</span>
            <span className="text-fog" aria-hidden="true"> → </span>
            <span className="sr-only"> before, </span>
            <span className="text-ectoplasm">{grimoire.levelAfter}%</span>
            <span className="sr-only"> after</span>
          </p>
        </div>
        <div className="rounded-xl border border-tomb bg-crypt p-5">
          <p className="text-fog text-sm">Fixes</p>
          <p className="text-3xl font-semibold">{grimoire.stats.fixes}</p>
          <p className="text-candle text-sm">{grimoire.stats.needsReview} need human review</p>
        </div>
        <div className="rounded-xl border border-tomb bg-crypt p-5">
          <p className="text-fog text-sm">Sources</p>
          <ul className="mt-1 flex flex-wrap gap-2">
            {sources.map((s) => (
              <li key={s}>
                <SourceTag source={s} /> <span className="text-sm">{grimoire.stats.bySource[s]}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <p className="mt-6 rounded-xl border border-candle/60 bg-crypt p-4 text-bone">
        {grimoire.levelAfter === 0 ? `${ZERO_LEVEL_MESSAGE} ` : ''}
        {DISCLAIMER}
      </p>

      <div className="mt-6 flex flex-wrap gap-3">
        <button
          type="button"
          className="min-h-[44px] rounded-lg border-2 border-ectoplasm px-4 font-semibold text-ectoplasm hover:bg-ectoplasm/10"
          onClick={() => download('grimoire.md', 'text/markdown', exportMarkdown(grimoire))}
        >
          Download Markdown
        </button>
        <button
          type="button"
          className="min-h-[44px] rounded-lg border border-[#3a3548] bg-tomb px-4 hover:border-ectoplasm"
          onClick={() => download('grimoire.json', 'application/json', exportJson(grimoire))}
        >
          Download JSON
        </button>
      </div>

      <section aria-labelledby="gr-fixes" className="mt-10">
        <h2 id="gr-fixes" className="font-display text-3xl">Every fix</h2>
        <p className="text-fog">Open a fix to see its before and after markup.</p>
        <ol className="mt-4 space-y-3">
          {grimoire.fixes.map((f, i) => (
            <FixRow key={`${f.selector}-${i}`} fix={f} n={i + 1} />
          ))}
        </ol>
      </section>

      {grimoire.alsoCleansed.length > 0 && (
        <section aria-labelledby="gr-also" className="mt-10">
          <h2 id="gr-also" className="font-display text-3xl">Also cleansed</h2>
          <ul className="mt-4 space-y-2">
            {grimoire.alsoCleansed.map((a, i) => (
              <li key={i} className="rounded-xl border border-tomb bg-crypt p-4">
                <code className="font-mono text-sm">{a.ruleId}</code>{' '}
                <span className="font-mono text-sm text-fog">{a.selector}</span>
                <p className="m-0 text-bone">{a.reason}</p>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section aria-labelledby="gr-human" className="mt-10">
        <h2 id="gr-human" className="font-display text-3xl">Spirits that need a human exorcist</h2>
        {wcagUnresolved.length === 0 && lesser.length === 0 ? (
          <p className="text-fog">Automated checks found nothing left. A person still has to test with assistive technology.</p>
        ) : (
          <ul className="mt-4 space-y-2">
            {[...wcagUnresolved, ...lesser].map((u, i) => (
              <li key={i} className="rounded-xl border border-tomb bg-crypt p-4">
                <div className="flex flex-wrap items-center gap-2">
                  <ImpactTag impact={u.impact} />
                  <code className="font-mono text-sm">{u.ruleId}</code>
                  {u.lesserHaunting && <span className="text-fog text-sm">lesser haunting (best practice)</span>}
                </div>
                <p className="m-0 mt-1">{u.description}</p>
                <p className="m-0 text-fog text-sm">
                  {u.nodes.length} element{u.nodes.length === 1 ? '' : 's'}
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}

export default function GrimoirePage() {
  const { id = '' } = useParams();
  const [load, setLoad] = useState<Load>({ status: 'loading' });
  usePageMeta({
    title: 'A sample Grimoire: every fix Possessed made to Haunted Hollow | Possessed',
    description: 'Before and after markup for every accessibility fix, its source and what needs human review.',
  });

  useEffect(() => {
    if (id !== 'demo') {
      setLoad({ status: 'missing' });
      return;
    }
    let cancelled = false;
    fetch('/grimoire/demo.json')
      .then((r) => {
        if (!r.ok) throw new Error(`The sample Grimoire could not be loaded (${r.status}).`);
        return r.json() as Promise<Grimoire>;
      })
      .then((g) => !cancelled && setLoad({ status: 'ready', grimoire: g }))
      .catch((e: unknown) => !cancelled && setLoad({ status: 'error', message: e instanceof Error ? e.message : String(e) }));
    return () => {
      cancelled = true;
    };
  }, [id]);

  return (
    <div className="min-h-screen bg-void text-bone">
      <header className="border-b border-tomb">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-4 px-6 py-4">
          <Link to="/" className="font-display text-2xl text-bone no-underline hover:text-ectoplasm">
            Possessed
          </Link>
          <Link to="/seance" className="ml-auto text-spectre underline hover:text-bone">
            Run the exorcism yourself
          </Link>
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-6 py-10">
        <p className="text-fog text-sm uppercase tracking-widest">Sample report · read only</p>
        <h1 className="font-display text-4xl sm:text-5xl">The Grimoire of Haunted Hollow</h1>
        {load.status === 'loading' && (
          <p role="status" className="mt-6 text-fog">
            Opening the Grimoire…
          </p>
        )}
        {load.status === 'missing' && (
          <p className="mt-6">
            This Grimoire is not here. Possessed keeps reports on your machine, so only the{' '}
            <Link className="text-spectre underline" to="/grimoire/demo">
              sample Grimoire
            </Link>{' '}
            can be opened from a link.
          </p>
        )}
        {load.status === 'error' && (
          <p className="mt-6 text-[#ff6b81]" role="alert">
            {load.message}
          </p>
        )}
        {load.status === 'ready' && (
          <>
            <p className="mt-2 text-fog">
              Recorded on {new Date(load.grimoire.finishedAt).toLocaleDateString('en-GB', { dateStyle: 'long' })} from the
              in-browser Séance, with prebaked AI answers and heuristics.
            </p>
            <div className="mt-8">
              <GrimoireView grimoire={load.grimoire} />
            </div>
          </>
        )}
      </main>
    </div>
  );
}
