import { defineConfig } from 'vitest/config';
import { resolve } from 'path';

export default defineConfig({
  // Tests use the workspace sources, so they never depend on a stale or missing build in dist/.
  resolve: {
    alias: {
      '@possessed/core': resolve(__dirname, '../../packages/core/src/index.ts'),
      '@possessed/console': resolve(__dirname, '../../packages/console/src/index.ts'),
    },
  },
  define: { __POSSESSED_VERSION__: JSON.stringify('test') },
  test: {
    environment: 'happy-dom',
    globals: true,
    include: ['src/**/*.test.ts', 'src/**/*.test.tsx', 'server/**/*.test.ts'],
  },
});
