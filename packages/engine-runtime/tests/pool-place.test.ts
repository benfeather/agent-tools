import { mkdirSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'

import { afterEach, expect, it, vi } from 'vitest'

import { gpuSize } from '../src/gpu-pool.ts'
import { gib, memoryPool, poolsRoot, poolSize } from '../src/index.ts'
import { configFile } from '../src/machine-config.ts'

afterEach(() => {
  vi.unstubAllEnvs()
})

it("the pools live in ENGINE_RUNTIME_STATE_DIR, else the user's state folder, never the cache", () => {
  vi.stubEnv('ENGINE_RUNTIME_STATE_DIR', '/pools')
  expect(poolsRoot()).toBe('/pools')
  vi.stubEnv('ENGINE_RUNTIME_STATE_DIR', '')
  vi.stubEnv('XDG_CACHE_HOME', '/cache')
  vi.stubEnv('XDG_STATE_HOME', '/state')
  expect(poolsRoot()).toBe('/state/engine-runtime')
  vi.stubEnv('XDG_STATE_HOME', '')
  expect(poolsRoot()).toBe(join(homedir(), '.local', 'state', 'engine-runtime'))
})

it("the machine's config file sizes every pool, and its variables override it", () => {
  vi.stubEnv('ENGINE_RUNTIME_GPU_SLOTS', '')
  const file = configFile()
  mkdirSync(dirname(file), { recursive: true })
  writeFileSync(file, JSON.stringify({ slots: 5, gpuSlots: 3, memoryBudgetGB: 0 }))
  expect(poolSize()).toEqual({ size: 5, source: `slots in ${file}` })
  expect(gpuSize().size).toBe(3)
  expect(memoryPool()).toMatchObject({ size: 0, budget: { off: true } })
  vi.stubEnv('ENGINE_RUNTIME_SLOTS', '7')
  vi.stubEnv('ENGINE_RUNTIME_MEMORY_BUDGET_GB', '12')
  expect(poolSize().size).toBe(7)
  expect(gpuSize().size).toBe(3)
  expect(memoryPool().size).toBe(12 * gib)
})
