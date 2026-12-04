/**
 * Absolute site URL for canonical and Open Graph tags. SITE_URL wins; on Vercel
 * the production domain is provided as VERCEL_PROJECT_PRODUCTION_URL.
 */
export function siteUrl(env: Record<string, string | undefined>): string {
  const explicit = env['SITE_URL']?.trim();
  if (explicit) return explicit.replace(/\/+$/, '');
  const vercel = env['VERCEL_PROJECT_PRODUCTION_URL']?.trim();
  if (vercel) return `https://${vercel.replace(/^https?:\/\//, '').replace(/\/+$/, '')}`;
  return 'http://localhost:5173';
}
