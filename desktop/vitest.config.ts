import { defineConfig } from 'vitest/config'
import { fileURLToPath } from 'node:url'

export default defineConfig({
  resolve: {
    alias: { '@hermes/plugin-sdk': fileURLToPath(new URL('./tests/sdk-mock.tsx', import.meta.url)) },
  },
  esbuild: { jsx: 'automatic' },
  test: { environment: 'jsdom', include: ['tests/**/*.test.ts', 'tests/**/*.test.tsx'] },
})
