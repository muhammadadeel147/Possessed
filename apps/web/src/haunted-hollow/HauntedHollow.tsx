import { useEffect, useState } from 'react';
import { Routes, Route, useLocation } from 'react-router-dom';
import { HHHeader } from './components/HHHeader';
import { HHFooter } from './components/HHFooter';
import { HHCartDrawer } from './components/HHCartDrawer';
import { HHHome } from './pages/HHHome';
import { HHProduct } from './pages/HHProduct';
import { HHCheckout } from './pages/HHCheckout';
import './haunted-hollow.css';
import { findSeanceHost } from '../seance/bridge';

/**
 * Haunted Hollow — intentionally inaccessible demo store.
 * This component deliberately removes the lang attribute from <html>
 * while mounted. This is the ONLY place this is allowed.
 */
export function HauntedHollow() {
  const [cartOpen, setCartOpen] = useState(false);
  const location = useLocation();

  // BUG: remove lang attribute from <html> while Haunted Hollow is mounted — bug-27
  useEffect(() => {
    const html = document.documentElement;
    const originalLang = html.getAttribute('lang');
    html.removeAttribute('lang');
    return () => {
      if (originalLang) {
        html.setAttribute('lang', originalLang);
      } else {
        html.removeAttribute('lang');
      }
    };
  }, []);

  // Dev/test hook: lets Playwright and scripts/generate-prebaked.ts drive the
  // fixers against this page. Not present in production builds.
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    let cancelled = false;
    let unmountPanel: (() => void) | null = null;
    void import('./dev-hook').then(({ installDevHook }) => {
      if (!cancelled) installDevHook();
    });
    // Read once at mount; the panel is a dev tool, not part of routing.
    if (new URLSearchParams(window.location.search).has('ritual')) {
      void import('./dev-ritual-panel').then(({ mountRitualPanel }) => {
        if (!cancelled) unmountPanel = mountRitualPanel();
      });
    }
    return () => {
      cancelled = true;
      unmountPanel?.();
      delete (window as unknown as { __possessed?: unknown }).__possessed;
    };
  }, []);

  // Inside the /seance iframe: hand a SeanceController to the parent's console.
  // Loaded lazily, so the standalone store carries no Possessed code.
  useEffect(() => {
    const host = findSeanceHost(window);
    if (!host) return;
    let cancelled = false;
    let stop: (() => void) | null = null;
    void import('../seance/guest').then(({ startGuest }) => {
      if (!cancelled) stop = startGuest(host);
    });
    return () => {
      cancelled = true;
      stop?.();
    };
  }, []);

  // Scroll to top on route change
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [location.pathname]);

  return (
    <div className="hh-root" data-hh-id="hh-root">
      {/*
        ACCESSIBLE BANNER — this banner itself must be accessible,
        per the spec requirement. It is a real landmark with real contrast.
      */}
      <div
        role="banner"
        style={{
          background: '#1a1209',
          color: '#ece6d9',
          textAlign: 'center',
          padding: '10px 16px',
          fontSize: '13px',
          lineHeight: 1.5,
          borderBottom: '1px solid #3d2e1a',
        }}
      >
        <strong>Haunted Hollow is intentionally inaccessible.</strong>{' '}
        It's a demo for{' '}
        <a
          href="/"
          style={{ color: '#7cffb2', textDecoration: 'underline' }}
        >
          Possessed
        </a>
        .
      </div>

      <HHHeader onCartOpen={() => setCartOpen(true)} />

      <Routes>
        <Route path="/" element={<HHHome />} />
        <Route path="/p/:slug" element={<HHProduct />} />
        <Route path="/checkout" element={<HHCheckout />} />
      </Routes>

      <HHFooter />
      <HHCartDrawer open={cartOpen} onClose={() => setCartOpen(false)} />
    </div>
  );
}
