// The Vitest setup engine-runtime, blender-cli and godot-cli share; each config passes only what is its own.
import { realpathSync } from 'node:fs'
import { tmpdir } from 'node:os'

import { configDefaults, defineConfig } from 'vitest/config'
import type { ViteUserConfig } from 'vitest/config'

import { DealtShards } from './shards.ts'
import { testLimitMs, waitLimitMs } from './waits.ts'

/** What a package's config says for itself. */
export interface PackageTests {
  /** Each file run before every test file, such as the package's pool isolation. */
  readonly setupFiles: readonly string[]
  /** Each test file a run of its own takes instead, such as the packed tarball's test. */
  readonly exclude?: readonly string[]
}

/**
 * The config of a package whose suite runs through Bun (`bun --bun vitest`) and calls Bun's APIs.
 * @param tests - The package's own part of the config.
 * @returns The Vitest config for the package.
 */
export function packageConfig(tests: PackageTests): ViteUserConfig {
  return defineConfig({
    test: {
      include: ['tests/**/*.test.ts'],
      // A fixture may be a package with a suite of its own, which its own test runs
      exclude: [...configDefaults.exclude, 'tests/fixtures/**', ...(tests.exclude ?? [])],
      setupFiles: [...tests.setupFiles],
      pool: 'forks',
      sequence: { sequencer: DealtShards },
      env: {
        // The temp folder by its real path: macOS's /var/folders is a link to /private/var, which
        // git reports for a checkout made there, so a fixture's path and the path the package
        // resolves for it would differ only by the link
        TMPDIR: realpathSync(tmpdir()),
      },
      environment: 'node',
      slowTestThreshold: 100,
      testTimeout: testLimitMs,
      hookTimeout: testLimitMs,
      expect: { poll: { timeout: waitLimitMs } },
    },
  })
}
