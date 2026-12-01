import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Relative base so the build works from any path (GitHub Pages serves it under /progressive-overload/).
  base: './',
  build: {
    target: 'es2022',
  },
  test: {
    include: ['tests/**/*.test.ts'],
    environment: 'node',
  },
});
