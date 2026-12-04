import { useCallback, useState, useSyncExternalStore } from 'react';
import * as Tabs from '@radix-ui/react-tabs';
import type { ConsoleBackend } from '../backend';
import type { Connection } from '../types';
import { GearIcon } from './glyphs';
import { SeanceTab } from './SeanceTab';
import { GrimoireTab } from './GrimoireTab';
import { SettingsTab } from './SettingsTab';
import { AboutTab } from './AboutTab';

type TabId = 'seance' | 'grimoire' | 'settings' | 'about';

function ConnectionScreen({ connection, backend }: { connection: Exclude<Connection, { status: 'ready' }>; backend: ConsoleBackend }) {
  if (connection.status === 'connecting') {
    return (
      <div className="sc-card" aria-busy="true">
        <p className="sc-empty-title">Lighting the candles…</p>
        <div className="sc-shimmer" />
        <div className="sc-shimmer" style={{ width: '70%' }} />
      </div>
    );
  }
  if (connection.status === 'unsupported') {
    return (
      <div className="sc-card sc-empty">
        <p className="sc-empty-title">This page resists the séance</p>
        <p className="sc-muted">{connection.reason}</p>
      </div>
    );
  }
  if (connection.status === 'needs-access') {
    return (
      <div className="sc-card sc-empty">
        <p className="sc-empty-title">The door is closed</p>
        <p className="sc-muted">Possessed needs your permission to enter {connection.origin}.</p>
        <button type="button" className="sc-button sc-button-primary" style={{ marginTop: 12 }} onClick={() => void backend.retry?.()}>
          Allow on this site
        </button>
      </div>
    );
  }
  return (
    <div className="sc-card sc-empty sc-error" role="alert">
      <p className="sc-empty-title">The séance was interrupted</p>
      <p className="sc-muted">{connection.message}</p>
      {backend.retry && (
        <button type="button" className="sc-button" style={{ marginTop: 12 }} onClick={() => void backend.retry?.()}>
          Try again
        </button>
      )}
    </div>
  );
}

export function SeanceConsole({ backend }: { backend: ConsoleBackend }) {
  const state = useSyncExternalStore(
    useCallback((cb: () => void) => backend.subscribe(cb), [backend]),
    () => backend.getState(),
  );
  const settings = useSyncExternalStore(
    useCallback((cb: () => void) => backend.subscribeSettings(cb), [backend]),
    () => backend.getSettings(),
  );
  const [tab, setTab] = useState<TabId>('seance');
  const [localAnnouncement, setLocalAnnouncement] = useState('');

  const seance = state.seance;
  const ready = state.connection.status === 'ready' && seance;
  const announcement = localAnnouncement || seance?.announcement.text || '';

  return (
    <div className="sc">
      <header className="sc-header">
        <h1 className="sc-wordmark">Possessed</h1>
        <span className="sc-host">{seance?.page.hostname || ''}</span>
        <button
          type="button"
          className="sc-icon-button"
          aria-label="Settings"
          aria-pressed={tab === 'settings'}
          onClick={() => setTab(tab === 'settings' ? 'seance' : 'settings')}
        >
          <GearIcon />
        </button>
      </header>

      <Tabs.Root value={tab} onValueChange={(v) => setTab(v as TabId)}>
        <Tabs.List className="sc-tablist" aria-label="Séance Console sections">
          <Tabs.Trigger className="sc-tab" value="seance">Séance</Tabs.Trigger>
          <Tabs.Trigger className="sc-tab" value="grimoire">
            Grimoire{seance?.grimoire ? ` (${seance.grimoire.stats.fixes})` : ''}
          </Tabs.Trigger>
          <Tabs.Trigger className="sc-tab" value="settings">Settings</Tabs.Trigger>
          <Tabs.Trigger className="sc-tab" value="about">About</Tabs.Trigger>
        </Tabs.List>

        <Tabs.Content className="sc-panel" value="seance">
          {ready ? (
            <SeanceTab seance={seance} settings={settings} backend={backend} />
          ) : (
            <ConnectionScreen connection={state.connection as Exclude<Connection, { status: 'ready' }>} backend={backend} />
          )}
        </Tabs.Content>
        <Tabs.Content className="sc-panel" value="grimoire">
          <GrimoireTab
            grimoire={seance?.grimoire ?? null}
            hostname={seance?.page.hostname ?? ''}
            announce={(t) => {
              setLocalAnnouncement(t);
              setTimeout(() => setLocalAnnouncement(''), 4000);
            }}
          />
        </Tabs.Content>
        <Tabs.Content className="sc-panel" value="settings">
          <SettingsTab settings={settings} backend={backend} />
        </Tabs.Content>
        <Tabs.Content className="sc-panel" value="about">
          <AboutTab version={backend.version} />
        </Tabs.Content>
      </Tabs.Root>

      <p className="sc-sr-only" role="status" aria-live="polite">{announcement}</p>
    </div>
  );
}
