import { afterEach, expect, it } from 'vitest'

import { describeWait, gib, repositoryPool } from '../src/index.ts'
import { checkout } from './fixtures.ts'

const closing: (() => void)[] = []
afterEach(() => {
  for (const close of closing.splice(0)) close()
})

function scratch() {
  const { ws, close } = checkout()
  closing.push(close)
  return ws
}

const since = '2026-01-01T00:00:00.000Z'

it('a wait names each thing it waits for', () => {
  const ws = scratch()
  const floor = { floorGB: 4, setting: 'BLENDER_CLI_MEMORY_FLOOR_GB' }
  const said = describeWait(ws, repositoryPool(ws), {
    slots: 3,
    since,
    gpu: true,
    memory: 2 * gib,
    floor,
  })
  expect(said).toContain('3 engine slots')
  expect(said).toMatch(/GPU lease/u)
  expect(said).toMatch(/engine memory/u)
  expect(said).toContain(floor.setting)
})

it('a wait leaves out what it does not wait for', () => {
  const ws = scratch()
  const said = describeWait(ws, repositoryPool(ws), { slots: 1, since, gpu: false, memory: 0 })
  expect(said).not.toMatch(/GPU|engine memory|available memory/u)
})
