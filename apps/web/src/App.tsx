import { lazy, Suspense } from 'react';
import { Routes, Route } from 'react-router-dom';
import { Landing } from './landing/Landing';

// Every route except the landing page loads on demand, so "/" stays small.
const HauntedHollow = lazy(() => import('./haunted-hollow/HauntedHollow').then((m) => ({ default: m.HauntedHollow })));
const SeancePage = lazy(() => import('./seance/SeancePage'));
const GrimoirePage = lazy(() => import('./grimoire/GrimoirePage'));
const SpiritsPlayground = lazy(() => import('./dev/SpiritsPlayground').then((m) => ({ default: m.SpiritsPlayground })));
const NotFound = lazy(() => import('./site/NotFound'));

function Loading() {
  return (
    <div role="status" className="min-h-screen bg-void text-fog flex items-center justify-center">
      Lighting the candles…
    </div>
  );
}

export default function App() {
  return (
    <Suspense fallback={<Loading />}>
      <Routes>
        <Route path="/" element={<Landing />} />
        <Route path="/seance" element={<SeancePage />} />
        <Route path="/grimoire/:id" element={<GrimoirePage />} />
        <Route path="/haunted-hollow/*" element={<HauntedHollow />} />
        {import.meta.env.DEV && <Route path="/dev/spirits" element={<SpiritsPlayground />} />}
        <Route path="*" element={<NotFound />} />
      </Routes>
    </Suspense>
  );
}
