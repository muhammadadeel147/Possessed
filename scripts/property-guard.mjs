/**
 * Runs every core property test with at least 1,000 cases each (FC_NUM_RUNS).
 * Used by the property-guard hook; fast-check prints the shrunk counterexample
 * of any failure. Usage: pnpm guard:props
 */
import { spawnSync } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const core = resolve(dirname(fileURLToPath(import.meta.url)), '../packages/core');
const result = spawnSync('npx', ['vitest', 'run', '.prop.test.ts'], {
  cwd: core,
  stdio: 'inherit',
  shell: process.platform === 'win32',
  env: { ...process.env, FC_NUM_RUNS: process.env.FC_NUM_RUNS ?? '1000' },
});
process.exit(result.status ?? 1);
