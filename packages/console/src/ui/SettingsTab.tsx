import { useEffect, useId, useState } from 'react';
import type { Availability } from '@possessed/core';
import type { ConsoleBackend } from '../backend';
import type { Pacing, Settings } from '../types';
import { Slider, Switch } from './controls';

const PACINGS: { value: Pacing; label: string; hint: string }[] = [
  { value: 'cinematic', label: 'Cinematic', hint: 'Slow enough to watch every fix (good for demos).' },
  { value: 'normal', label: 'Normal', hint: 'A short pause between fixes.' },
  { value: 'fast', label: 'Fast', hint: 'No pauses.' },
];

const ON_DEVICE_TEXT: Record<Availability, string> = {
  available: 'Ready. Gemini Nano runs on this device; nothing leaves it.',
  downloadable: 'Available to download (about 2–4 GB, once).',
  downloading: 'Downloading…',
  unavailable: 'Unavailable on this device (it needs more GPU or RAM, or a newer Chrome). Other tiers still work.',
};

function OnDeviceSection({ backend }: { backend: ConsoleBackend }) {
  const controls = backend.onDevice;
  const [status, setStatus] = useState<Availability | 'checking'>('checking');
  const [progress, setProgress] = useState<number | null>(null);

  useEffect(() => {
    let live = true;
    if (!controls) { setStatus('unavailable'); return; }
    void controls.availability().then((s) => live && setStatus(s)).catch(() => live && setStatus('unavailable'));
    return () => { live = false; };
  }, [controls]);

  const download = async () => {
    if (!controls) return;
    setProgress(0);
    setStatus('downloading');
    const ok = await controls.download((f) => setProgress(f));
    setProgress(null);
    setStatus(ok ? await controls.availability() : 'unavailable');
  };

  return (
    <div className="sc-stack">
      <h3 className="sc-h3">On-device AI 🔒</h3>
      <p className="sc-muted" aria-live="polite">{status === 'checking' ? 'Checking…' : ON_DEVICE_TEXT[status]}</p>
      {status === 'downloadable' && (
        <button type="button" className="sc-button" onClick={() => void download()}>Download on-device AI</button>
      )}
      {progress !== null && (
        <progress className="sc-progress" max={1} value={progress} aria-label="On-device AI download" />
      )}
    </div>
  );
}

export function SettingsTab({ settings, backend }: { settings: Settings; backend: ConsoleBackend }) {
  const update = (p: Partial<Settings>) => void backend.updateSettings(p);
  const endpointId = useId();
  const voiceId = useId();
  const [voices, setVoices] = useState<string[]>(() => backend.voices());
  const [imageAccess, setImageAccess] = useState<boolean | null>(null);
  const [rate, setRate] = useState(settings.voiceRate);

  useEffect(() => setRate(settings.voiceRate), [settings.voiceRate]);
  useEffect(() => {
    if (typeof speechSynthesis === 'undefined') return;
    const load = () => setVoices(backend.voices());
    speechSynthesis.addEventListener('voiceschanged', load);
    return () => speechSynthesis.removeEventListener('voiceschanged', load);
  }, [backend]);
  useEffect(() => {
    void backend.imageAccess?.granted().then(setImageAccess);
  }, [backend]);

  return (
    <>
      <section className="sc-card sc-stack" aria-labelledby="sc-set-motion">
        <h2 id="sc-set-motion" className="sc-h2">Motion</h2>
        <Switch
          label="Calm Mode"
          description="Removes shaking, wisps and fades. Simulations still work."
          checked={settings.calmMode}
          onChange={(v) => update({ calmMode: v })}
        />
        <Switch
          label="Follow the ritual"
          description="Scroll each element into view before it is fixed."
          checked={settings.followRitual}
          onChange={(v) => update({ followRitual: v })}
        />
        <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
          <legend style={{ fontWeight: 600, marginBottom: 6 }}>Exorcism pace</legend>
          {PACINGS.map((p) => (
            <label key={p.value} className="sc-row" style={{ alignItems: 'flex-start', marginBottom: 6 }}>
              <input
                type="radio"
                name="sc-pacing"
                value={p.value}
                checked={settings.pacing === p.value}
                onChange={() => update({ pacing: p.value })}
                style={{ marginTop: 5 }}
              />
              <span>
                {p.label}
                <span className="sc-muted" style={{ display: 'block' }}>{p.hint}</span>
              </span>
            </label>
          ))}
        </fieldset>
      </section>

      <section className="sc-card sc-stack" aria-labelledby="sc-set-ai">
        <h2 id="sc-set-ai" className="sc-h2">AI tiers</h2>
        <p className="sc-muted">
          Alt text and button names come from the first tier with a good answer. Every AI answer is flagged for human review.
        </p>
        <OnDeviceSection backend={backend} />
        <div className="sc-stack">
          <Switch
            label="Allow cloud AI fallback ☁️"
            description="Sends page snippets and downscaled images to the Possessed API, which uses Groq. Off by default in the extension."
            checked={settings.cloud}
            onChange={(v) => update({ cloud: v })}
          />
          <label htmlFor={endpointId} className="sc-muted">Cloud API address</label>
          <input
            id={endpointId}
            className="sc-input"
            type="url"
            inputMode="url"
            placeholder="https://your-project.vercel.app/api"
            value={settings.cloudEndpoint}
            onChange={(e) => update({ cloudEndpoint: e.target.value })}
          />
        </div>
        {backend.imageAccess && (
          <div className="sc-stack">
            <h3 className="sc-h3">Fetch images for AI descriptions</h3>
            <p className="sc-muted">
              {imageAccess
                ? 'Allowed. Possessed can read images on other sites to describe them.'
                : 'Lets the AI see images hosted on other domains. Chrome will ask for permission to read all sites.'}
            </p>
            {!imageAccess && (
              <button
                type="button"
                className="sc-button"
                onClick={() => void backend.imageAccess!.request().then(setImageAccess)}
              >
                Allow image access
              </button>
            )}
          </div>
        )}
        <div>
          <h3 className="sc-h3">Heuristics ⚠️</h3>
          <p className="sc-muted">Always on. Guesses from filenames, icons and nearby text when no AI answers.</p>
        </div>
      </section>

      <section className="sc-card sc-stack" aria-labelledby="sc-set-void">
        <h2 id="sc-set-void" className="sc-h2">The Void</h2>
        <label htmlFor={voiceId} className="sc-muted">Voice</label>
        <select id={voiceId} className="sc-select" value={settings.voiceName} onChange={(e) => update({ voiceName: e.target.value })}>
          <option value="">Automatic (a local English voice)</option>
          {voices.map((v) => <option key={v} value={v}>{v}</option>)}
        </select>
        <span className="sc-muted">Speaking rate {rate.toFixed(2)}×</span>
        <Slider
          label="Void speaking rate"
          min={0.8}
          max={1.6}
          step={0.05}
          value={rate}
          valueText={(v) => `${v.toFixed(2)} times`}
          onChange={setRate}
          onCommit={(v) => update({ voiceRate: v })}
        />
      </section>

      {backend.environment === 'extension' && (
        <section className="sc-card sc-stack" aria-labelledby="sc-set-ext">
          <h2 id="sc-set-ext" className="sc-h2">Extension</h2>
          <Switch
            label="Release spirits when the panel closes"
            description="Removes every spirit from the page when you close this panel or switch tabs. Fixes stay until the page reloads."
            checked={settings.releaseOnDisconnect}
            onChange={(v) => update({ releaseOnDisconnect: v })}
          />
        </section>
      )}
    </>
  );
}
