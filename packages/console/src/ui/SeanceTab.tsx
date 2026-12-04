import { useEffect, useState } from 'react';
import type { DrainMode } from '@possessed/core';
import { levelSentence } from '@possessed/core';
import type { ConsoleBackend } from '../backend';
import type { SeanceState, Settings, SpiritState } from '../types';
import { SpiritGlyph } from './glyphs';
import { ReviewBadge, Slider, SourceBadge, Switch } from './controls';

const DRAIN_MODES: { value: DrainMode; label: string }[] = [
  { value: 'protanopia', label: 'Protanopia (red-blind)' },
  { value: 'deuteranopia', label: 'Deuteranopia (green-blind)' },
  { value: 'tritanopia', label: 'Tritanopia (blue-blind)' },
  { value: 'achromatopsia', label: 'Achromatopsia (no colour)' },
];

function SafetyNotice({ backend }: { backend: ConsoleBackend }) {
  return (
    <section className="sc-card" aria-labelledby="sc-safety-title" style={{ borderColor: 'var(--candle)' }}>
      <h2 id="sc-safety-title" className="sc-h2">Before we begin</h2>
      <p style={{ margin: '0 0 12px' }}>
        Possessed simulates visual and motor effects including blur, motion and shaking. Nothing flashes, but you can
        turn on Calm Mode to remove motion.
      </p>
      <div className="sc-row">
        <button type="button" className="sc-button sc-button-primary" onClick={() => void backend.updateSettings({ safetyAccepted: true })}>
          Begin the séance
        </button>
        <button
          type="button"
          className="sc-button"
          onClick={() => void backend.updateSettings({ safetyAccepted: true, calmMode: true })}
        >
          Begin in Calm Mode
        </button>
      </div>
    </section>
  );
}

function Meter({ seance, backend, disabled }: { seance: SeanceState; backend: ConsoleBackend; disabled: boolean }) {
  const level = seance.level;
  return (
    <section className="sc-card" aria-labelledby="sc-meter-title">
      <h2 id="sc-meter-title" className="sc-h3">Possession Level</h2>
      <div
        role="meter"
        aria-labelledby="sc-meter-title"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={level ?? 0}
        aria-valuetext={level === null ? 'Not measured yet' : `${level}% possessed`}
        className="sc-meter-track"
        style={{ marginTop: 8 }}
      >
        <div className="sc-meter-fill" style={{ width: `${level ?? 0}%` }} />
        <div className="sc-meter-ticks" />
      </div>
      <p className="sc-level">{level === null ? 'Unmeasured' : `${level}%`}</p>
      <p className="sc-muted">
        {level === null ? 'Summon an audit to measure the haunting.' : levelSentence(level)}
      </p>
      {seance.audit && (
        <p className="sc-muted">
          Last audit: {seance.audit.violations} violations across {seance.audit.rules} rules.
        </p>
      )}
      <button
        type="button"
        className="sc-button"
        style={{ marginTop: 10 }}
        disabled={disabled || seance.auditing || !!seance.exorcism?.running}
        onClick={() => void backend.command({ name: 'audit' }).catch(() => {})}
      >
        {seance.auditing ? 'Summoning…' : 'Summon audit'}
      </button>
    </section>
  );
}

function SpiritCard({ spirit, seance, backend, disabled }: {
  spirit: SpiritState; seance: SeanceState; backend: ConsoleBackend; disabled: boolean;
}) {
  const [value, setValue] = useState(Math.round(spirit.intensity * 100));
  useEffect(() => setValue(Math.round(spirit.intensity * 100)), [spirit.intensity]);
  const linked =
    spirit.violations === 0
      ? seance.audit ? 'No linked violations' : 'Not audited yet'
      : `${spirit.violations} linked violation${spirit.violations === 1 ? '' : 's'}`;

  return (
    <li className={`sc-card${spirit.active ? ' sc-card-active' : ''}`} data-spirit={spirit.id}>
      <div className="sc-spirit-head">
        <SpiritGlyph id={spirit.id} />
        <div className="sc-spirit-title">
          <h3 className="sc-h3">{spirit.name}</h3>
          <p className="sc-muted">{spirit.condition}</p>
        </div>
        <Switch
          label={spirit.name}
          showLabel={false}
          checked={spirit.active}
          disabled={disabled}
          onChange={(on) => void backend.command({ name: 'spirit', id: spirit.id, active: on }).catch(() => {})}
        />
      </div>
      <p className="sc-note">{spirit.note}</p>
      <div className="sc-row" style={{ justifyContent: 'space-between', marginBottom: 4 }}>
        <span className="sc-muted">Intensity {value}%</span>
        <span className="sc-row" style={{ gap: 6 }}>
          {spirit.auto && <span className="sc-badge sc-badge-auto">Auto</span>}
          <span className="sc-badge">{linked}</span>
        </span>
      </div>
      <Slider
        label={`${spirit.name} intensity`}
        min={0}
        max={100}
        step={5}
        value={value}
        disabled={disabled}
        valueText={(v) => `${v}%`}
        onChange={setValue}
        onCommit={(v) => void backend.command({ name: 'intensity', id: spirit.id, intensity: v / 100 }).catch(() => {})}
      />
      {spirit.id === 'drain' && (
        <div style={{ marginTop: 10 }}>
          <label htmlFor="sc-drain-mode" className="sc-muted" style={{ display: 'block', marginBottom: 4 }}>
            Colour vision type
          </label>
          <select
            id="sc-drain-mode"
            className="sc-select"
            value={seance.drainMode}
            disabled={disabled}
            onChange={(e) => void backend.command({ name: 'drainMode', mode: e.target.value as DrainMode })}
          >
            {DRAIN_MODES.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
          </select>
        </div>
      )}
      {spirit.id === 'void' && spirit.active && (
        <p className="sc-muted" style={{ marginTop: 8 }}>
          In the page: arrow keys move, H headings, B buttons, K links, A autoplay, Esc leaves the Void.
        </p>
      )}
    </li>
  );
}

function ExorcismPanel({ seance, backend, disabled }: { seance: SeanceState; backend: ConsoleBackend; disabled: boolean }) {
  const ex = seance.exorcism;
  const running = !!ex?.running;
  const label = running ? `Exorcising… ${ex!.done}/${ex!.total}` : 'Begin Exorcism';
  const send = (name: 'exorcise' | 'pause' | 'resume' | 'cancel' | 'undo') =>
    void backend.command({ name }).catch(() => {});

  return (
    <section className="sc-card" aria-labelledby="sc-exorcism-title">
      <h2 id="sc-exorcism-title" className="sc-h2">The Exorcism</h2>
      <button
        type="button"
        className="sc-button sc-button-primary sc-button-wide"
        disabled={disabled || running || seance.auditing}
        onClick={() => send('exorcise')}
      >
        {label}
      </button>
      {ex && running && (
        <progress className="sc-progress" style={{ marginTop: 8 }} max={Math.max(1, ex.total)} value={ex.done} aria-label="Exorcism progress" />
      )}
      <div className="sc-row" style={{ marginTop: 10 }}>
        {running && (
          <>
            <button type="button" className="sc-button" onClick={() => send(ex!.paused ? 'resume' : 'pause')}>
              {ex!.paused ? 'Resume' : 'Pause'}
            </button>
            <button type="button" className="sc-button" onClick={() => send('cancel')}>Cancel</button>
          </>
        )}
        {!running && seance.grimoire && (
          <button type="button" className="sc-button" onClick={() => send('undo')}>Undo all</button>
        )}
      </div>
      {seance.feed.length > 0 && (
        <>
          <h3 className="sc-h3" style={{ marginTop: 14 }}>Cleansed</h3>
          <ol className="sc-list" aria-label="Exorcism feed" style={{ marginTop: 6, maxHeight: 260, overflowY: 'auto' }}>
            {seance.feed.map((f) => (
              <li key={f.seq} className="sc-feed-item">
                <SourceBadge source={f.source} />
                <span><code>{f.ruleId}</code> {f.text}</span>
                {f.needsReview && <ReviewBadge />}
              </li>
            ))}
          </ol>
        </>
      )}
    </section>
  );
}

export function SeanceTab({ seance, settings, backend }: { seance: SeanceState; settings: Settings; backend: ConsoleBackend }) {
  const locked = !settings.safetyAccepted;
  const busy = !!seance.exorcism?.running;
  return (
    <>
      {locked && <SafetyNotice backend={backend} />}
      {seance.error && (
        <p className="sc-card sc-error" role="alert">{seance.error}</p>
      )}
      <Meter seance={seance} backend={backend} disabled={locked} />
      <section aria-labelledby="sc-spirits-title" className="sc-stack">
        <div className="sc-row" style={{ justifyContent: 'space-between' }}>
          <h2 id="sc-spirits-title" className="sc-h2" style={{ margin: 0 }}>The Spirits</h2>
          {seance.spirits.some((s) => s.active) && (
            <button type="button" className="sc-button" onClick={() => void backend.command({ name: 'releaseAll' })}>
              Release all
            </button>
          )}
        </div>
        <p className="sc-muted">Each spirit is a rough simulation. It cannot replicate lived experience.</p>
        <ul className="sc-list sc-spirits">
          {seance.spirits.map((s) => (
            <SpiritCard key={s.id} spirit={s} seance={seance} backend={backend} disabled={locked || busy} />
          ))}
        </ul>
      </section>
      <ExorcismPanel seance={seance} backend={backend} disabled={locked} />
    </>
  );
}
