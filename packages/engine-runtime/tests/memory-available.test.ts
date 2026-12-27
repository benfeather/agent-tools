import { writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { expect, it } from 'vitest'

import { availableBytes } from '../src/memory.ts'
import { checkout } from './fixtures.ts'
import { onPlatform } from './platform.ts'

it("reads Linux's MemAvailable, not its total or free memory", async () => {
  const { ws, close } = checkout()
  const meminfo = join(ws.root, 'meminfo')
  writeFileSync(meminfo, 'MemTotal:       32000000 kB\nMemAvailable:   1000 kB\n')
  expect(await onPlatform('linux', () => availableBytes(meminfo))).toBe(1000 * 1024)
  close()
})
