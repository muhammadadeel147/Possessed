/**
 * Vercel function entry. `pnpm build:api` bundles this file and everything it
 * imports into apps/web/api/ai.js, so the deployed function has no relative imports.
 */

import { capOf, handle, json, MemoryQuota } from './ai-handler';
import type { ApiEnv } from './ai-handler';

// Read the environment without depending on Node's type definitions.
const env: ApiEnv =
  (globalThis as unknown as { process?: { env: Record<string, string | undefined> } }).process?.env ?? {};

const quota = new MemoryQuota(capOf(env));

export default {
  fetch(request: Request): Promise<Response> {
    return handle(request, env, quota).catch(() => json(500, { error: 'Internal error' }));
  },
};
