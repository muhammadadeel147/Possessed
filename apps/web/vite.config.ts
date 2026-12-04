import { defineConfig, loadEnv } from 'vite';
import type { Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { resolve } from 'path';
import { readFileSync } from 'fs';
import { build } from 'esbuild';
import { siteUrl } from './src/site/site-url';

/**
 * Serve /api/* in `pnpm dev` with the same handler Vercel runs in production.
 * GROQ_API_KEY is read from apps/web/.env.local on the server side only.
 */
function devApi(env: Record<string, string>): Plugin {
  return {
    name: 'possessed-dev-api',
    apply: 'serve',
    configureServer(server) {
      let quota: unknown = null;
      server.middlewares.use(async (req, res, next) => {
        if (!req.url?.startsWith('/api/')) return next();
        try {
          const mod = (await server.ssrLoadModule('/server/ai-handler.ts')) as typeof import('./server/ai-handler');
          quota ??= new mod.MemoryQuota(mod.capOf(env));
          const chunks: Buffer[] = [];
          for await (const c of req) chunks.push(c as Buffer);
          const headers = new Headers();
          for (const [k, v] of Object.entries(req.headers)) if (typeof v === 'string') headers.set(k, v);
          const request = new Request(`http://${req.headers.host ?? 'localhost'}${req.url}`, {
            method: req.method ?? 'GET',
            headers,
            ...(req.method === 'GET' || req.method === 'HEAD' ? {} : { body: Buffer.concat(chunks) }),
          });
          const response = await mod.handle(request, env, quota as InstanceType<typeof mod.MemoryQuota>);
          res.statusCode = response.status;
          response.headers.forEach((value, key) => res.setHeader(key, value));
          res.end(Buffer.from(await response.arrayBuffer()));
        } catch (err) {
          next(err);
        }
      });
    },
  };
}

/**
 * Bundle the bookmarklet (bookmarklet/main.ts) into public/bookmarklet.js, a
 * single self-contained IIFE. Runs at dev-server start and before every build.
 * The output is generated, so it is git-ignored.
 */
function bookmarklet(): Plugin {
  let done: Promise<void> | null = null;
  return {
    name: 'possessed-bookmarklet',
    buildStart() {
      done ??= build({
        entryPoints: [resolve(__dirname, 'bookmarklet/main.ts')],
        outfile: resolve(__dirname, 'public/bookmarklet.js'),
        bundle: true,
        format: 'iife',
        minify: true,
        target: 'es2020',
        legalComments: 'none',
        alias: { '@possessed/core': resolve(__dirname, '../../packages/core/src/index.ts') },
        logLevel: 'warning',
      }).then(() => undefined);
      return done;
    },
  };
}

function siteMeta(url: string): Plugin {
  return {
    name: 'possessed-site-meta',
    transformIndexHtml: (html) => html.replaceAll('%SITE_URL%', url),
  };
}

const pkg = JSON.parse(readFileSync(resolve(__dirname, 'package.json'), 'utf8')) as { version: string };

export default defineConfig(({ mode }) => {
  // Empty prefix loads every variable for the server; only VITE_* reach the browser.
  const env = loadEnv(mode, __dirname, '');
  return {
    plugins: [react(), devApi(env), bookmarklet(), siteMeta(siteUrl({ ...env, ...process.env }))],
    define: { __POSSESSED_VERSION__: JSON.stringify(pkg.version) },
    resolve: {
      alias: {
        '@possessed/core': resolve(__dirname, '../../packages/core/src/index.ts'),
      },
    },
  };
});
