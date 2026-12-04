import { useMemo, useState } from 'react';
import type { FixSource, Grimoire, Impact } from '@possessed/core';
import { exportJson, exportMarkdown, htmlDiff, ZERO_LEVEL_MESSAGE, DISCLAIMER } from '@possessed/core';
import { ReviewBadge, SourceBadge } from './controls';

const SOURCES: FixSource[] = ['rule', 'prebaked', 'on-device', 'cloud', 'heuristic'];
const IMPACTS: Impact[] = ['critical', 'serious', 'moderate', 'minor'];

function download(name: string, text: string, type: string): void {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function slug(host: string): string {
  return host.replace(/[^a-z0-9.-]+/gi, '-').replace(/^-|-$/g, '') || 'page';
}

function Diff({ before, after }: { before: string; after: string }) {
  const diff = htmlDiff(before, after);
  if (!diff) return <p className="sc-muted">No DOM change.</p>;
  return (
    <pre className="sc-diff">
      {diff.split('\n').map((line, i) => {
        const cls =
          line.startsWith('+++') || line.startsWith('---') || line.startsWith('@@') ? 'sc-diff-meta'
          : line.startsWith('+') ? 'sc-diff-add'
          : line.startsWith('-') ? 'sc-diff-del' : undefined;
        return <span key={i} className={cls}>{line}{'\n'}</span>;
      })}
    </pre>
  );
}

export function GrimoireTab({ grimoire, hostname, announce }: {
  grimoire: Grimoire | null; hostname: string; announce: (t: string) => void;
}) {
  const [source, setSource] = useState<FixSource | 'all'>('all');
  const [impact, setImpact] = useState<Impact | 'all'>('all');
  const [reviewOnly, setReviewOnly] = useState(false);

  const fixes = useMemo(
    () =>
      (grimoire?.fixes ?? []).filter(
        (f) => (source === 'all' || f.source === source) && (impact === 'all' || f.impact === impact) && (!reviewOnly || f.needsReview),
      ),
    [grimoire, source, impact, reviewOnly],
  );

  if (!grimoire) {
    return (
      <div className="sc-card sc-empty">
        <p className="sc-empty-title">The Grimoire is empty</p>
        <p className="sc-muted">Begin an exorcism and every fix will be written here.</p>
      </div>
    );
  }

  const base = `grimoire-${slug(hostname)}`;
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(exportMarkdown(grimoire));
      announce('Grimoire copied as Markdown.');
    } catch {
      announce('Copying failed. Use Download instead.');
    }
  };

  return (
    <>
      <section className="sc-card" aria-labelledby="sc-grimoire-title">
        <h2 id="sc-grimoire-title" className="sc-h2">Grimoire</h2>
        <p style={{ margin: '0 0 6px' }}>
          {grimoire.levelBefore}% possessed before, {grimoire.levelAfter}% after.{' '}
          {grimoire.levelAfter === 0 && ZERO_LEVEL_MESSAGE}
        </p>
        <p className="sc-muted">
          {grimoire.stats.fixes} fixes, {grimoire.stats.needsReview} need human review, {grimoire.unresolved.length} rules left for a human.
        </p>
        <div className="sc-row" style={{ marginTop: 12 }}>
          <button type="button" className="sc-button" onClick={() => void copy()}>Copy Markdown</button>
          <button type="button" className="sc-button" onClick={() => download(`${base}.md`, exportMarkdown(grimoire), 'text/markdown')}>
            Download .md
          </button>
          <button type="button" className="sc-button" onClick={() => download(`${base}.json`, exportJson(grimoire), 'application/json')}>
            Download .json
          </button>
        </div>
      </section>

      <section className="sc-card" aria-labelledby="sc-filters-title">
        <h3 id="sc-filters-title" className="sc-h3">Filter fixes</h3>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginTop: 8 }}>
          <div>
            <label htmlFor="sc-f-source" className="sc-muted">Source</label>
            <select id="sc-f-source" className="sc-select" value={source} onChange={(e) => setSource(e.target.value as FixSource | 'all')}>
              <option value="all">All sources</option>
              {SOURCES.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="sc-f-impact" className="sc-muted">Impact</label>
            <select id="sc-f-impact" className="sc-select" value={impact} onChange={(e) => setImpact(e.target.value as Impact | 'all')}>
              <option value="all">All impacts</option>
              {IMPACTS.map((i) => <option key={i} value={i}>{i}</option>)}
            </select>
          </div>
        </div>
        <label className="sc-row" style={{ marginTop: 10 }}>
          <input type="checkbox" checked={reviewOnly} onChange={(e) => setReviewOnly(e.target.checked)} />
          Only fixes that need human review
        </label>
        <p className="sc-muted" aria-live="polite" style={{ marginTop: 6 }}>
          Showing {fixes.length} of {grimoire.fixes.length} fixes.
        </p>
      </section>

      <ol className="sc-list" aria-label="Fixes">
        {fixes.map((f, i) => (
          <li key={`${f.ruleId}-${f.selector}-${i}`}>
            <details className="sc-fix">
              <summary>
                <code className="sc-code">{f.ruleId}</code>
                <span className="sc-badge">{f.impact}</span>
                <SourceBadge source={f.source} />
                {f.needsReview && <ReviewBadge />}
              </summary>
              <p className="sc-muted" style={{ marginTop: 8 }}>
                <code className="sc-code">{f.hhId ? `[data-hh-id="${f.hhId}"]` : f.selector}</code>
                {f.wcag.length > 0 && <> · WCAG {f.wcag.join(', ')}</>}
              </p>
              {f.note && <p style={{ margin: '6px 0 0', fontSize: 13 }}>{f.note}</p>}
              <Diff before={f.before} after={f.after} />
            </details>
          </li>
        ))}
      </ol>

      {grimoire.unresolved.length > 0 && (
        <section className="sc-card" aria-labelledby="sc-unresolved-title">
          <h3 id="sc-unresolved-title" className="sc-h3">Spirits that need a human exorcist</h3>
          <ul className="sc-list" style={{ marginTop: 8 }}>
            {grimoire.unresolved.map((u) => (
              <li key={u.ruleId} style={{ fontSize: 13 }}>
                <code className="sc-code">{u.ruleId}</code> ({u.impact}{u.lesserHaunting ? ', lesser haunting' : ''}): {u.description}{' '}
                <a href={u.helpUrl} target="_blank" rel="noreferrer">How to fix<span className="sc-sr-only"> {u.ruleId} (opens in a new tab)</span></a>
              </li>
            ))}
          </ul>
        </section>
      )}
      <p className="sc-muted">{DISCLAIMER}</p>
    </>
  );
}
