import { defineConfig, loadEnv } from 'vite';
import type { Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { resolve } from 'path';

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

export default defineConfig(({ mode }) => {
  // Empty prefix loads every variable for the server; only VITE_* reach the browser.
  const env = loadEnv(mode, __dirname, '');
  return {
    plugins: [react(), devApi(env)],
    resolve: {
      alias: {
        '@possessed/core': resolve(__dirname, '../../packages/core/src/index.ts'),
      },
    },
  };
});
