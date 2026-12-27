import { testLimitMs } from '@agent-tools/vitest-setup/waits'
import { configDefaults, defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    exclude: [...configDefaults.exclude, 'tests/tarball.test.ts'],
    slowTestThreshold: 100,
    testTimeout: testLimitMs,
    hookTimeout: testLimitMs,
  },
})
