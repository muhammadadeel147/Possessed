/**
 * Dev-only Séance panel for /haunted-hollow?ritual (Stage 8 preview).
 * Renders inside Possessed's shadow host so audits, the Scramble and the Void
 * never see it. The real Séance Console arrives in Stages 9 and 10.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import { createRoot } from 'react-dom/client';
import {
  CloudProvider,
  createDefaultFixerRegistry,
  createPossession,
  exportMarkdown,
  levelSentence,
  MemoryCache,
  PrebakedProvider,
  TieredAi,
} from '@possessed/core';
import type { Grimoire, Possession, Ritual } from '@possessed/core';

const C = {
  void: '#07060B', crypt: '#121019', tomb: '#1C1926', bone: '#ECE6D9', fog: '#B9B4C4',
  ectoplasm: '#7CFFB2', candle: '#F5C66B', blood: '#E0485F',
};

const PACING = { cinematic: 700, normal: 350, fast: 0 } as const;
type Pacing = keyof typeof PACING;

function meterColour(level: number): string {
  return level < 34 ? C.ectoplasm : level < 67 ? C.candle : C.blood;
}

const button = (primary = false, disabled = false): CSSProperties => ({
  font: '600 13px/1.2 Inter, system-ui, sans-serif',
  padding: '8px 12px',
  borderRadius: 4,
  cursor: disabled ? 'not-allowed' : 'pointer',
  opacity: disabled ? 0.5 : 1,
  background: primary ? 'transparent' : C.tomb,
  color: primary ? C.ectoplasm : C.bone,
  border: `${primary ? 2 : 1}px solid ${primary ? C.ectoplasm : '#3A3548'}`,
});

function Panel({ possession }: { possession: Possession }) {
  const [level, setLevel] = useState<number | null>(null);
  const [busy, setBusy] = useState<'audit' | 'exorcism' | null>(null);
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [paused, setPaused] = useState(false);
  const [pacing, setPacing] = useState<Pacing>('normal');
  const [haunted, setHaunted] = useState(false);
  const [announcement, setAnnouncement] = useState('');
  const [grimoire, setGrimoire] = useState<Grimoire | null>(null);
  const ritualRef = useRef<Ritual | null>(null);
  const spiritAc = useRef<AbortController | null>(null);

  const fixers = useMemo(() => {
    const ai = new TieredAi({
      providers: [PrebakedProvider.fromUrl('/prebaked/haunted-hollow.json'), new CloudProvider({ endpoint: '/api' })],
      cache: new MemoryCache(),
    });
    return createDefaultFixerRegistry({ ai: { ai } });
  }, []);

  useEffect(() => {
    const off = [
      possession.events.on('level:change', (e) => {
        setLevel(e.level);
        setAnnouncement(levelSentence(e.level));
      }),
      possession.events.on('exorcism:progress', (e) => setProgress({ done: e.done, total: e.total })),
      possession.events.on('fix:done', (e) => {
        const note = e.record.result.note?.split('. ')[0];
        setAnnouncement(`Cleansed ${e.record.task.ruleId}${note ? `: ${note}` : ''}.`);
      }),
      possession.events.on('spirit:banished', (e) => {
        if (possession.spirits.get(e.id)?.active) return; // the toast announces it
      }),
    ];
    return () => off.forEach((f) => f());
  }, [possession]);

  const summon = useCallback(async () => {
    setBusy('audit');
    try {
      const l = await possession.audit();
      setLevel(l);
      setAnnouncement(levelSentence(l));
    } finally {
      setBusy(null);
    }
  }, [possession]);

  const toggleSpirits = useCallback(async () => {
    if (haunted) {
      possession.spirits.exorcise('fog');
      possession.spirits.exorcise('tremor');
      spiritAc.current?.abort();
      setHaunted(false);
      return;
    }
    if (!possession.lastAudit) await summon();
    spiritAc.current = new AbortController();
    const ctx = possession.context(spiritAc.current.signal);
    possession.spirits.possess('fog', ctx, 0.45);
    possession.spirits.possess('tremor', ctx, 0.5);
    setHaunted(true);
  }, [haunted, possession, summon]);

  const exorcise = useCallback(async () => {
    setGrimoire(null);
    setPaused(false);
    setBusy('exorcism');
    try {
      if (!possession.lastAudit) setLevel(await possession.audit());
      const ritual = possession.ritual({ fixers, pacingMs: PACING[pacing] });
      ritualRef.current = ritual;
      const { summary, grimoire: g } = await ritual.run();
      setLevel(summary.levelAfter);
      setGrimoire(g);
      setAnnouncement(`${levelSentence(summary.levelAfter)} ${summary.applied} fixes applied.`);
      if (!possession.spirits.get('fog')?.active && !possession.spirits.get('tremor')?.active) setHaunted(false);
    } finally {
      setBusy(null);
    }
  }, [fixers, pacing, possession]);

  const undo = useCallback(async () => {
    const ritual = ritualRef.current;
    if (!ritual) return;
    setBusy('audit');
    try {
      const l = await ritual.undoAll();
      setLevel(l);
      setGrimoire(null);
      setAnnouncement(`Every fix undone. ${levelSentence(l)}`);
    } finally {
      setBusy(null);
    }
  }, []);

  const download = useCallback(() => {
    if (!grimoire) return;
    const blob = new Blob([exportMarkdown(grimoire)], { type: 'text/markdown' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'grimoire-haunted-hollow.md';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }, [grimoire]);

  const running = busy === 'exorcism';
  const label = running ? `Exorcising… ${progress.done}/${progress.total}` : 'Begin Exorcism';

  return (
    <section
      aria-label="Séance dev panel"
      style={{
        position: 'fixed', top: 52, right: 16, width: 300, zIndex: 30, pointerEvents: 'auto',
        background: C.crypt, color: C.bone, border: `1px solid ${C.tomb}`, borderRadius: 8, padding: 16,
        font: '14px/1.6 Inter, system-ui, sans-serif', boxShadow: '0 16px 48px rgba(0,0,0,0.55)',
      }}
    >
      <h2 style={{ margin: '0 0 4px', font: '24px/1.2 "IM Fell English SC", Georgia, serif' }}>Séance</h2>
      <p style={{ margin: '0 0 12px', fontSize: 12, color: C.fog }}>Dev preview of the exorcism ritual.</p>

      <div
        role="meter"
        aria-label="Possession level"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={level ?? 0}
        aria-valuetext={level === null ? 'Not measured yet' : `${level}% possessed`}
        style={{ height: 10, background: C.tomb, borderRadius: 5, overflow: 'hidden' }}
      >
        <div style={{
          width: `${level ?? 0}%`, height: '100%', background: meterColour(level ?? 0),
          transition: 'width 600ms cubic-bezier(.2,.8,.2,1)',
        }} />
      </div>
      <p style={{ margin: '8px 0 12px', fontSize: 13 }}>
        {level === null ? 'Summon an audit to measure the haunting.' : levelSentence(level)}
      </p>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
        <button type="button" style={button(false, busy !== null)} disabled={busy !== null} onClick={summon}>
          {busy === 'audit' ? 'Auditing…' : 'Summon audit'}
        </button>
        <button type="button" style={button(false, running)} disabled={running} aria-pressed={haunted} onClick={toggleSpirits}>
          {haunted ? 'Release Fog + Tremor' : 'Possess Fog + Tremor'}
        </button>
      </div>

      <label style={{ display: 'block', margin: '12px 0 4px', fontSize: 12, color: C.fog }} htmlFor="pacing">
        Ritual pace
      </label>
      <select
        id="pacing"
        value={pacing}
        disabled={running}
        onChange={(e) => setPacing(e.target.value as Pacing)}
        style={{ width: '100%', padding: 6, background: C.tomb, color: C.bone, border: '1px solid #3A3548', borderRadius: 4 }}
      >
        <option value="cinematic">Cinematic</option>
        <option value="normal">Normal</option>
        <option value="fast">Fast</option>
      </select>

      <button
        type="button"
        style={{ ...button(true, running), width: '100%', marginTop: 12, padding: '12px' }}
        disabled={running}
        onClick={exorcise}
      >
        {label}
      </button>

      {running && (
        <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
          <button
            type="button"
            style={button()}
            onClick={() => {
              const ex = ritualRef.current?.exorcism;
              if (!ex) return;
              if (paused) ex.resume(); else ex.pause();
              setPaused(!paused);
            }}
          >
            {paused ? 'Resume' : 'Pause'}
          </button>
          <button type="button" style={button()} onClick={() => ritualRef.current?.exorcism.cancel()}>
            Stop
          </button>
        </div>
      )}

      <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
        <button type="button" style={button(false, !grimoire)} disabled={!grimoire} onClick={download}>
          Download Grimoire
        </button>
        <button type="button" style={button(false, !ritualRef.current || busy !== null)} disabled={!ritualRef.current || busy !== null} onClick={undo}>
          Undo all
        </button>
      </div>

      {grimoire && (
        <p style={{ margin: '10px 0 0', fontSize: 12, color: C.fog }}>
          {grimoire.stats.fixes} fixes, {grimoire.stats.needsReview} need human review,{' '}
          {grimoire.unresolved.length} rules left for a human.
        </p>
      )}

      <p aria-live="polite" style={{ position: 'absolute', width: 1, height: 1, overflow: 'hidden', clip: 'rect(0 0 0 0)' }}>
        {announcement}
      </p>
    </section>
  );
}

/** Mount the panel; returns an unmount function. */
export function mountRitualPanel(): () => void {
  const possession = createPossession(document);
  const container = document.createElement('div');
  possession.host.addLayer('dev-ritual-panel', container);
  const root = createRoot(container);
  root.render(<Panel possession={possession} />);
  return () => {
    root.unmount();
    possession.destroy();
  };
}
