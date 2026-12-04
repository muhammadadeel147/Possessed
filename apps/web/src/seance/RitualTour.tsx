import { useEffect, useRef, useState, useSyncExternalStore, useCallback } from 'react';
import type { ConsoleBackend } from '@possessed/console';
import { TOUR_STEPS, runStep } from './tour-steps';

interface Props {
  backend: ConsoleBackend;
  /** Moves keyboard focus into the store (the Void listens there). */
  focusStore: () => void;
  onTarget: (selector: string | null) => void;
  onClose: () => void;
}

/**
 * Guided tour for judges: an intro (with the motion notice), five steps, and a
 * closing card. Each Next performs the next step, so clicking Next is enough.
 */
export function RitualTour({ backend, focusStore, onTarget, onClose }: Props) {
  const state = useSyncExternalStore(
    useCallback((cb: () => void) => backend.subscribe(cb), [backend]),
    () => backend.getState(),
  );
  const [index, setIndex] = useState(-1); // -1 intro, 0..4 steps, 5 done
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const nextButton = useRef<HTMLButtonElement>(null);
  const ready = state.connection.status === 'ready';
  const seance = state.seance;
  const step = index >= 0 && index < TOUR_STEPS.length ? TOUR_STEPS[index] : undefined;
  const voidActive = !!seance?.spirits.find((s) => s.id === 'void')?.active;
  const wasVoid = useRef(false);

  useEffect(() => {
    onTarget(step?.target ?? null);
  }, [step, onTarget]);

  useEffect(() => () => onTarget(null), [onTarget]);

  // Leaving the Void with Esc returns focus to the tour.
  useEffect(() => {
    if (wasVoid.current && !voidActive && step?.id === 'void') nextButton.current?.focus();
    wasVoid.current = voidActive;
  }, [voidActive, step]);

  async function go(to: number) {
    setError(null);
    const target = TOUR_STEPS[to];
    setIndex(to);
    if (!target) return;
    setBusy(true);
    try {
      if (target.id === 'void') focusStore();
      await runStep(backend, target.id);
      if (target.id === 'exorcise') setIndex(TOUR_STEPS.length);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  // Focus the new step's heading so screen reader users hear where they are,
  // except in the Void, where focus belongs to the store.
  useEffect(() => {
    if (index < 0 || step?.id === 'void') return;
    heading.current?.focus();
  }, [index, step]);

  async function begin(calm: boolean) {
    await backend.updateSettings({ safetyAccepted: true, ...(calm ? { calmMode: true } : {}) });
    await go(0);
  }

  async function finish() {
    await backend.command({ name: 'releaseAll' }).catch(() => {});
    onClose();
  }

  const exorcism = seance?.exorcism;
  const level = seance?.level;

  return (
    <section className="ss-tour" aria-labelledby="ss-tour-title">
      <div className="ss-tour-head">
        <p className="ss-tour-count">
          {index < 0 ? 'Ritual tour' : index < TOUR_STEPS.length ? `Step ${index + 1} of ${TOUR_STEPS.length}` : 'Tour complete'}
        </p>
        <button type="button" className="ss-link-button" onClick={() => void finish()}>
          End tour
        </button>
      </div>

      {index < 0 && (
        <>
          <h2 id="ss-tour-title" className="ss-tour-title" ref={heading} tabIndex={-1}>
            Five steps, about two minutes
          </h2>
          <p>
            You will feel four barriers on Haunted Hollow, then watch Possessed exorcise them. Possessed simulates blur,
            motion and shaking. Nothing flashes. Calm Mode removes the motion.
          </p>
          <div className="ss-row">
            <button type="button" className="ss-button ss-button-primary" disabled={!ready} onClick={() => void begin(false)}>
              Begin the tour
            </button>
            <button type="button" className="ss-button" disabled={!ready} onClick={() => void begin(true)}>
              Begin in Calm Mode
            </button>
          </div>
          {!ready && <p className="ss-muted">Waiting for the demo store to load…</p>}
        </>
      )}

      {step && (
        <>
          <h2 id="ss-tour-title" className="ss-tour-title" ref={heading} tabIndex={-1}>
            {step.title}
          </h2>
          <p>{step.body}</p>
          {step.id === 'void' && (
            <p>
              <button type="button" className="ss-link-button" onClick={focusStore}>
                Move focus back into the store
              </button>
            </p>
          )}
          {step.id === 'exorcise' && exorcism?.running && (
            <p className="ss-muted">
              Exorcising… {exorcism.done}/{exorcism.total}. The page is {level ?? '…'}% possessed.
            </p>
          )}
          {step.id !== 'exorcise' && (
            <div className="ss-row">
              <button
                ref={nextButton}
                type="button"
                className="ss-button ss-button-primary"
                disabled={busy}
                onClick={() => void go(index + 1)}
              >
                {TOUR_STEPS[index + 1]?.enterLabel ?? 'Next'}
              </button>
            </div>
          )}
        </>
      )}

      {index >= TOUR_STEPS.length && (
        <>
          <h2 id="ss-tour-title" className="ss-tour-title" ref={heading} tabIndex={-1}>
            The ritual is complete
          </h2>
          <p>
            {level === 0
              ? 'Automated checks find no more spirits. That does not make the store fully accessible: test it with a real screen reader.'
              : `The page is ${level ?? '…'}% possessed. Some barriers need a human exorcist.`}{' '}
            Open the Grimoire tab to see every fix, its source and what needs review.
          </p>
          <div className="ss-row">
            <button type="button" className="ss-button ss-button-primary" onClick={() => void finish()}>
              Finish
            </button>
          </div>
        </>
      )}

      {error && (
        <p className="ss-error" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}
