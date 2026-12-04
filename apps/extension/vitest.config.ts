import { defineConfig } from 'vitest/config';
import { resolve } from 'path';

export default defineConfig({
  resolve: {
    alias: {
      '@possessed/core': resolve(__dirname, '../../packages/core/src/index.ts'),
      '@possessed/console/types': resolve(__dirname, '../../packages/console/src/types.ts'),
      '@possessed/console': resolve(__dirname, '../../packages/console/src/index.ts'),
    },
  },
  test: {
    environment: 'happy-dom',
    globals: true,
    include: ['src/**/*.test.ts'],
  },
});
