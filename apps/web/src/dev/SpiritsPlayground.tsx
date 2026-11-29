/**
 * /dev/spirits — temporary dev playground for testing spirits visually.
 * Not included in the production bundle.
 */
import { useEffect, useRef, useState, useCallback } from 'react';
import {
  createPossession,
  type Possession,
  type DrainMode,
} from '@possessed/core';

const DRAIN_MODES: DrainMode[] = ['protanopia', 'deuteranopia', 'tritanopia', 'achromatopsia'];

export function SpiritsPlayground() {
  const possessionRef = useRef<Possession | null>(null);
  const acRef = useRef<AbortController | null>(null);

  const [fogOn, setFogOn] = useState(false);
  const [fogI, setFogI] = useState(0.5);
  const [drainOn, setDrainOn] = useState(false);
  const [drainI, setDrainI] = useState(0.8);
  const [drainMode, setDrainMode] = useState<DrainMode>('protanopia');
  const [tunnelOn, setTunnelOn] = useState(false);
  const [tunnelI, setTunnelI] = useState(0.6);
  const [scrambleOn, setScrambleOn] = useState(false);
  const [scrambleI, setScrambleI] = useState(0.7);
  const [tremorOn, setTremorOn] = useState(false);
  const [tremorI, setTremorI] = useState(0.6);
  const [voidOn, setVoidOn] = useState(false);
  const [voidI, setVoidI] = useState(0.8);
  const [possLevel, setPossLevel] = useState<number | null>(null);
  const [auditing, setAuditing] = useState(false);

  useEffect(() => {
    const possession = createPossession(document, { calmMode: false });
    possessionRef.current = possession;
    return () => {
      possession.destroy();
      acRef.current?.abort();
    };
  }, []);

  const getCtx = useCallback(() => {
    acRef.current?.abort();
    const ac = new AbortController();
    acRef.current = ac;
    return possessionRef.current!.context(ac.signal);
  }, []);

  // Fog
  const toggleFog = useCallback(() => {
    const p = possessionRef.current!;
    if (fogOn) { p.spirits.exorcise('fog'); setFogOn(false); }
    else { p.spirits.possess('fog', getCtx(), fogI); setFogOn(true); }
  }, [fogOn, fogI, getCtx]);

  // Drain
  const toggleDrain = useCallback(() => {
    const p = possessionRef.current!;
    if (drainOn) { p.spirits.exorcise('drain'); setDrainOn(false); }
    else { p.spirits.possess('drain', getCtx(), drainI); setDrainOn(true); }
  }, [drainOn, drainI, getCtx]);

  const handleDrainMode = useCallback((mode: DrainMode) => {
    setDrainMode(mode);
    const spirit = possessionRef.current!.spirits.get('drain');
    if (spirit && 'setMode' in spirit) {
      (spirit as { setMode: (m: DrainMode) => void }).setMode(mode);
    }
  }, []);

  // Tunnel
  const toggleTunnel = useCallback(() => {
    const p = possessionRef.current!;
    if (tunnelOn) { p.spirits.exorcise('tunnel'); setTunnelOn(false); }
    else { p.spirits.possess('tunnel', getCtx(), tunnelI); setTunnelOn(true); }
  }, [tunnelOn, tunnelI, getCtx]);

  // Scramble
  const toggleScramble = useCallback(() => {
    const p = possessionRef.current!;
    if (scrambleOn) { p.spirits.exorcise('scramble'); setScrambleOn(false); }
    else { p.spirits.possess('scramble', getCtx(), scrambleI); setScrambleOn(true); }
  }, [scrambleOn, scrambleI, getCtx]);

  // Tremor
  const toggleTremor = useCallback(() => {
    const p = possessionRef.current!;
    if (tremorOn) { p.spirits.exorcise('tremor'); setTremorOn(false); }
    else { p.spirits.possess('tremor', getCtx(), tremorI); setTremorOn(true); }
  }, [tremorOn, tremorI, getCtx]);

  // Void
  const toggleVoid = useCallback(() => {
    const p = possessionRef.current!;
    if (voidOn) { p.spirits.exorcise('void'); setVoidOn(false); }
    else { p.spirits.possess('void', getCtx(), voidI); setVoidOn(true); }
  }, [voidOn, voidI, getCtx]);

  const triggerAutoplay = useCallback(() => {
    const doc = document;
    const event = new KeyboardEvent('keydown', { key: 'A', bubbles: true, cancelable: true });
    doc.dispatchEvent(event);
  }, []);

  const runAudit = useCallback(async () => {
    if (!possessionRef.current) return;
    setAuditing(true);
    try {
      const level = await possessionRef.current.audit();
      setPossLevel(level);
    } finally {
      setAuditing(false);
    }
  }, []);

  return (
    <div style={{ fontFamily: 'Inter, sans-serif', background: '#07060B', color: '#ECE6D9', minHeight: '100vh', padding: '32px' }}>
      <h1 style={{ fontFamily: '"IM Fell English SC", serif', fontSize: '2rem', marginBottom: '8px' }}>
        Spirits Playground
      </h1>
      <p style={{ color: '#A49FB0', marginBottom: '32px', fontSize: '14px' }}>
        Dev page — toggle each spirit on this page. Haunted Hollow iframe below.
      </p>

      {/* Possession meter */}
      <div style={{ marginBottom: '32px', display: 'flex', alignItems: 'center', gap: '16px' }}>
        <button
          onClick={runAudit}
          disabled={auditing}
          style={{ padding: '10px 20px', background: 'transparent', border: '2px solid #7CFFB2', color: '#7CFFB2', cursor: 'pointer', fontSize: '13px', fontWeight: 600, letterSpacing: '0.06em', borderRadius: '4px', opacity: auditing ? 0.5 : 1 }}
        >
          {auditing ? 'Auditing…' : 'Summon Audit'}
        </button>
        {possLevel !== null && (
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <div
              role="meter"
              aria-valuenow={possLevel}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label="Possession level"
              style={{ width: '200px', height: '12px', background: '#1C1926', borderRadius: '6px', overflow: 'hidden' }}
            >
              <div style={{
                width: `${possLevel}%`,
                height: '100%',
                background: possLevel < 40 ? '#7CFFB2' : possLevel < 70 ? '#F5C66B' : '#E0485F',
                borderRadius: '6px',
                transition: 'width 600ms cubic-bezier(.2,.8,.2,1)',
              }} />
            </div>
            <span style={{ fontSize: '14px', fontWeight: 700, color: possLevel < 40 ? '#7CFFB2' : possLevel < 70 ? '#F5C66B' : '#E0485F' }}>
              {possLevel}% possessed
            </span>
          </div>
        )}
      </div>

      <div style={{ display: 'flex', gap: '16px', flexWrap: 'wrap', marginBottom: '32px' }}>
        <SpiritCard name="🌫️ The Fog" condition="Low vision" active={fogOn} intensity={fogI}
          onToggle={toggleFog} onIntensity={(v) => { setFogI(v); if (fogOn) possessionRef.current!.spirits.setIntensity('fog', v); }} />

        <SpiritCard name="🩸 The Drain" condition="Colour vision deficiency" active={drainOn} intensity={drainI}
          onToggle={toggleDrain} onIntensity={(v) => { setDrainI(v); if (drainOn) possessionRef.current!.spirits.setIntensity('drain', v); }}
          extra={
            <div style={{ marginTop: '8px' }}>
              {DRAIN_MODES.map((m) => (
                <button key={m} onClick={() => handleDrainMode(m)}
                  style={{ marginRight: '4px', padding: '2px 8px', fontSize: '11px', background: drainMode === m ? '#7CFFB2' : '#1C1926', color: drainMode === m ? '#07060B' : '#ECE6D9', border: '1px solid #7CFFB2', cursor: 'pointer', borderRadius: '2px' }}>
                  {m}
                </button>
              ))}
            </div>
          }
        />

        <SpiritCard name="👁️ The Tunnel" condition="Tunnel vision" active={tunnelOn} intensity={tunnelI}
          onToggle={toggleTunnel} onIntensity={(v) => { setTunnelI(v); if (tunnelOn) possessionRef.current!.spirits.setIntensity('tunnel', v); }} />

        <SpiritCard name="🔀 The Scramble" condition="Dyslexia-like letter instability" active={scrambleOn} intensity={scrambleI}
          onToggle={toggleScramble} onIntensity={(v) => { setScrambleI(v); if (scrambleOn) possessionRef.current!.spirits.setIntensity('scramble', v); }} />

        <SpiritCard name="🤚 The Tremor" condition="Motor tremor" active={tremorOn} intensity={tremorI}
          onToggle={toggleTremor} onIntensity={(v) => { setTremorI(v); if (tremorOn) possessionRef.current!.spirits.setIntensity('tremor', v); }} />

        <SpiritCard name="🕳️ The Void" condition="Blindness / screen reader" active={voidOn} intensity={voidI}
          onToggle={toggleVoid} onIntensity={(v) => { setVoidI(v); if (voidOn) possessionRef.current!.spirits.setIntensity('void', v); }}
          extra={
            voidOn
              ? <button onClick={triggerAutoplay} style={{ marginTop: '8px', padding: '4px 12px', background: '#1C1926', color: '#7CFFB2', border: '1px solid #7CFFB2', cursor: 'pointer', fontSize: '12px', borderRadius: '3px' }}>
                  ▶ Autoplay (A)
                </button>
              : null
          }
        />
      </div>

      <div>
        <h2 style={{ fontSize: '14px', letterSpacing: '0.1em', textTransform: 'uppercase', color: '#A49FB0', marginBottom: '8px' }}>
          Test surface — Haunted Hollow
        </h2>
        <iframe src="/haunted-hollow" title="Haunted Hollow preview"
          style={{ width: '100%', height: '600px', border: '1px solid #1C1926', borderRadius: '4px' }} />
      </div>
    </div>
  );
}

interface SpiritCardProps {
  name: string; condition: string; active: boolean; intensity: number;
  onToggle: () => void; onIntensity: (v: number) => void; extra?: React.ReactNode;
}

function SpiritCard({ name, condition, active, intensity, onToggle, onIntensity, extra }: SpiritCardProps) {
  return (
    <div style={{ background: '#121019', border: `1px solid ${active ? '#7CFFB2' : '#1C1926'}`, borderRadius: '6px', padding: '20px', minWidth: '220px', boxShadow: active ? '0 0 16px rgba(124,255,178,0.12)' : 'none' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
        <span style={{ fontWeight: 600 }}>{name}</span>
        <button onClick={onToggle} aria-pressed={active}
          style={{ padding: '4px 12px', background: active ? '#7CFFB2' : 'transparent', color: active ? '#07060B' : '#7CFFB2', border: '1px solid #7CFFB2', borderRadius: '3px', cursor: 'pointer', fontSize: '12px', fontWeight: 600 }}>
          {active ? 'On' : 'Off'}
        </button>
      </div>
      <div style={{ fontSize: '12px', color: '#A49FB0', marginBottom: '12px' }}>{condition}</div>
      <label style={{ fontSize: '12px', color: '#A49FB0', display: 'block', marginBottom: '4px' }}>
        Intensity: {Math.round(intensity * 100)}%
      </label>
      <input type="range" min={0} max={1} step={0.01} value={intensity}
        onChange={(e) => onIntensity(Number(e.target.value))}
        style={{ width: '100%', accentColor: '#7CFFB2' }}
        aria-label={`${name} intensity`} />
      {extra}
    </div>
  );
}
