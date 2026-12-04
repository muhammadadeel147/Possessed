/**
 * Build the extension into apps/extension/dist (or dist-e2e).
 *
 *   tsx scripts/build.ts            production build
 *   tsx scripts/build.ts --watch    rebuild on change (pnpm dev:ext)
 *   tsx scripts/build.ts --e2e      test build: adds localhost host permissions so
 *                                   Playwright can inject without a user gesture
 *
 * Three separate builds, because Chrome needs different formats:
 * - content.js: one self-contained classic script (executeScript cannot load modules)
 * - service-worker.js: one ES module
 * - sidepanel.html: a normal page
 */

import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build, createLogger } from 'vite';
import type { InlineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const watch = process.argv.includes('--watch');
const e2e = process.argv.includes('--e2e');
const OUT = resolve(ROOT, e2e ? 'dist-e2e' : 'dist');

const alias = [
  { find: '@possessed/core', replacement: resolve(ROOT, '../../packages/core/src/index.ts') },
  { find: '@possessed/console/types', replacement: resolve(ROOT, '../../packages/console/src/types.ts') },
  { find: '@possessed/console', replacement: resolve(ROOT, '../../packages/console/src/index.ts') },
];

// Radix ships "use client" directives for React Server Components; harmless in a bundle.
const logger = createLogger('warn');
const warn = logger.warn.bind(logger);
logger.warn = (msg, opts) => {
  if (!msg.includes('Module level directives')) warn(msg, opts);
};

const base = (extra: InlineConfig): InlineConfig => ({
  configFile: false,
  root: ROOT,
  customLogger: logger,
  resolve: { alias },
  define: { 'process.env.NODE_ENV': JSON.stringify(watch ? 'development' : 'production') },
  ...extra,
});

function writeManifest(): void {
  const manifest = JSON.parse(readFileSync(resolve(ROOT, 'manifest.json'), 'utf8')) as Record<string, unknown>;
  const pkg = JSON.parse(readFileSync(resolve(ROOT, 'package.json'), 'utf8')) as { version: string };
  manifest.version = pkg.version;
  if (e2e) manifest.host_permissions = ['http://localhost/*', 'http://127.0.0.1/*'];
  writeFileSync(resolve(OUT, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
  cpSync(resolve(ROOT, 'public/icons'), resolve(OUT, 'icons'), { recursive: true });
}

async function main(): Promise<void> {
  rmSync(OUT, { recursive: true, force: true });
  mkdirSync(OUT, { recursive: true });
  const watchOpt = watch ? { watch: {} } : {};

  await build(base({
    build: {
      outDir: OUT, emptyOutDir: false, sourcemap: watch, minify: !watch, ...watchOpt,
      lib: { entry: resolve(ROOT, 'src/content.ts'), formats: ['iife'], name: 'PossessedContent', fileName: () => 'content.js' },
    },
  }));

  await build(base({
    build: {
      outDir: OUT, emptyOutDir: false, sourcemap: watch, minify: !watch, ...watchOpt,
      lib: { entry: resolve(ROOT, 'src/service-worker.ts'), formats: ['es'], fileName: () => 'service-worker.js' },
    },
  }));

  await build(base({
    root: resolve(ROOT, 'src/sidepanel'),
    base: './',
    plugins: [react()],
    build: {
      outDir: OUT, emptyOutDir: false, sourcemap: watch, ...watchOpt,
      rollupOptions: { input: resolve(ROOT, 'src/sidepanel/sidepanel.html') },
    },
  }));

  writeManifest();
  console.log(`Built ${e2e ? 'e2e ' : ''}extension → ${OUT}${watch ? ' (watching)' : ''}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
