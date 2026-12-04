import { Link } from 'react-router-dom';
import { usePageMeta } from './meta';

export default function NotFound() {
  usePageMeta({ title: 'Page not found | Possessed', description: 'This page is not part of Possessed.' });
  return (
    <main className="min-h-screen bg-void text-bone flex flex-col items-center justify-center gap-4 px-6 text-center">
      <h1 className="font-display text-4xl">Nothing haunts this address</h1>
      <p className="text-fog">The page you asked for does not exist.</p>
      <Link to="/" className="text-spectre underline hover:text-bone">
        Return to Possessed
      </Link>
    </main>
  );
}
