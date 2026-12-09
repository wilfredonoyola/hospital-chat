import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./vitest.setup.ts'],
    env: { NEXT_PUBLIC_API_URL: 'http://localhost:3001' },
    coverage: {
      provider: 'v8',
      // Feature logic and components; not the app/ routes (composition)
      // or configuration. See ADR 0007.
      include: ['src/features/**/*.{ts,tsx}', 'src/lib/**/*.ts'],
      exclude: ['**/*.test.{ts,tsx}'],
      reporter: ['text-summary', 'text'],
      // A floor, not a target: slightly below what was measured when introduced (67%
      // of lines). It goes up when coverage goes up; never lowered to make a PR pass.
      thresholds: { lines: 65, statements: 65, functions: 65, branches: 50 },
    },
  },
});
