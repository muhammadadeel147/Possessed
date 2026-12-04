import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { SeanceConsole } from '@possessed/console';
import '../../../../packages/console/src/ui/console.css';
import './seance.css';
import { HOST_KEY } from './bridge';
import { IframeBackend } from './iframe-backend';
import { RitualTour } from './RitualTour';
import { CoachMark } from './CoachMark';
import { usePageMeta } from '../site/meta';

const STORE_URL = '/haunted-hollow';

/**
 * /seance — the no-install demo. Haunted Hollow runs in a same-origin iframe
 * and attaches its controller to this page's console (see bridge.ts).
 */
export default function SeancePage() {
  usePageMeta({
    title: 'The Séance — possess Haunted Hollow in your browser | Possessed',
    description: 'Feel the barriers on a deliberately inaccessible demo store, then watch Possessed exorcise them. No install.',
  });
  const frame = useRef<HTMLIFrameElement>(null);
  const [frameKey, setFrameKey] = useState(0);
  const [backend] = useState(() => {
    const b = new IframeBackend({ version: __POSSESSED_VERSION__, onRetry: () => setFrameKey((k) => k + 1) });
    // Registered before the iframe renders, so the store always finds it.
    (window as unknown as Record<string, unknown>)[HOST_KEY] = b;
    return b;
  });
  const [touring, setTouring] = useState(() => new URLSearchParams(location.search).has('tour'));
  const [target, setTarget] = useState<string | null>(null);
  const consoleRef = useRef<HTMLDivElement>(null);
  const tourButton = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    (window as unknown as Record<string, unknown>)[HOST_KEY] = backend;
    return () => {
      delete (window as unknown as Record<string, unknown>)[HOST_KEY];
    };
  }, [backend]);

  const onFrameLoad = useCallback(() => {
    let path = '';
    try {
      path = frame.current?.contentWindow?.location.pathname ?? '';
    } catch {
      path = '';
    }
    if (!path.startsWith(STORE_URL)) {
      backend.lost('The demo frame left Haunted Hollow. Try again to bring the store back.');
    }
  }, [backend]);

  const focusStore = useCallback(() => {
    frame.current?.contentWindow?.focus();
  }, []);

  const closeTour = useCallback(() => {
    setTouring(false);
    setTarget(null);
    requestAnimationFrame(() => tourButton.current?.focus());
  }, []);

  return (
    <div className="ss-page">
      <header className="ss-bar">
        <Link to="/" className="ss-wordmark">
          Possessed
        </Link>
        <p className="ss-bar-note">The Séance: Haunted Hollow is intentionally inaccessible.</p>
        {!touring && (
          <button ref={tourButton} type="button" className="ss-button ss-button-primary" onClick={() => setTouring(true)}>
            Start the ritual tour
          </button>
        )}
      </header>
      <main className="ss-main">
        <div className="ss-stage">
          <iframe
            key={frameKey}
            ref={frame}
            className="ss-frame"
            src={STORE_URL}
            title="Haunted Hollow, an intentionally inaccessible demo store"
            onLoad={onFrameLoad}
          />
        </div>
        <div className="ss-console">
          {touring && <RitualTour backend={backend} focusStore={focusStore} onTarget={setTarget} onClose={closeTour} />}
          <div className="ss-console-scroll" ref={consoleRef}>
            <SeanceConsole backend={backend} />
          </div>
        </div>
      </main>
      <CoachMark selector={target} root={consoleRef.current} />
    </div>
  );
}
