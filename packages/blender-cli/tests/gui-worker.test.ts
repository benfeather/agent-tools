import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { gib, memoryPool, poolStatus } from '@agent-tools/engine-runtime'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { checkout } from '../src/checkout.ts'
import { entryPointPath } from '../src/entry-point.ts'
import type { GuiRequest } from '../src/gui-request.ts'
import { guiCommand, superviseGui } from '../src/gui-worker.ts'
import { fakeBlender, freePort, scratch, until, withFakes } from './fake.ts'
import { holdPool, slotsHeld, testMachine } from './held.ts'

/**
 * A supervisor request for the fake Blender `blender` on a free port, its files in `dir`.
 * @param blender - The fake Blender.
 * @param dir - The folder of the request's files.
 * @returns The request.
 */
async function request(blender: string, dir: string): Promise<GuiRequest> {
  return {
    cwd: dir,
    blender,
    port: await freePort(),
    status: join(dir, 'status.json'),
    marker: join(dir, 'started.json'),
    log: join(dir, 'gui.log'),
  }
}

afterEach(() => {
  vi.unstubAllEnvs()
})

describe('the GUI supervisor', () => {
  it('draws with Vulkan on the private display alone', async () => {
    const base = await request('blender', scratch())
    expect(guiCommand(base)).toContain('--gpu-backend')
    expect(guiCommand({ ...base, nativeDisplay: true })).not.toContain('--gpu-backend')
  })

  it("passes its claim of the machine's engine memory to Blender, which holds it until it quits", async () => {
    const blender = fakeBlender()
    vi.stubEnv('PATH', withFakes(blender)['PATH'])
    vi.stubEnv('BLENDER_CLI_GUI_MEMORY_GB', '1')
    vi.stubEnv('ENGINE_RUNTIME_MEMORY_BUDGET_GB', '64')
    vi.stubEnv('FAKE_GUI_MODE', 'exit')
    const exits = await request(blender, scratch())
    expect(await superviseGui(exits, testMachine())).toBe(1)
    expect(readFileSync(exits.log, 'utf8')).toContain(
      `memory claim: ${String(gib)} held by Blender`,
    )
    expect(poolStatus(memoryPool()).held).toBe(0)
  })

  it('answers a refusal before Blender starts in the status file', async () => {
    const blender = fakeBlender()
    vi.stubEnv('PATH', withFakes(blender)['PATH'])
    vi.stubEnv('BLENDER_CLI_MEMORY_FLOOR_GB', '64')
    const refused = await request(blender, scratch())
    expect(await superviseGui(refused, testMachine())).toBe(1)
    expect(existsSync(refused.marker)).toBe(false)
    expect(JSON.parse(readFileSync(refused.status, 'utf8'))).toMatchObject({
      state: 'failed',
      error: 'MEMORY_FLOOR_UNREACHABLE',
    })
  })
})

describe('the GUI supervisor, stopped', () => {
  it('exits 143 when stopped while it waits for a slot, before Blender starts', async () => {
    vi.stubEnv('ENGINE_RUNTIME_SLOTS', '1')
    const blender = fakeBlender()
    const dir = scratch()
    const queued = await request(blender, dir)
    const path = join(dir, 'request.json')
    writeFileSync(path, JSON.stringify(queued))
    const ws = checkout(dir)
    const holder = await holdPool(ws, 'bake')
    const env = withFakes(blender, { BLENDER_CLI_MEMORY_FLOOR_GB: '0' })
    const worker = Bun.spawn([process.execPath, entryPointPath('gui-worker'), path], { env })
    try {
      await until(() => slotsHeld(ws).waiting.length === 1)
      worker.kill('SIGTERM')
      expect(await worker.exited).toBe(143)
      expect(existsSync(queued.marker)).toBe(false)
    } finally {
      worker.kill('SIGKILL')
      await holder.release()
    }
  })

  it('exits 143 when stopped while its display starts', async () => {
    const blender = fakeBlender()
    const dir = scratch()
    const stopped = await request(blender, dir)
    const path = join(dir, 'request.json')
    writeFileSync(path, JSON.stringify(stopped))
    // A real process reads the machine's free memory, so no floor: else it waits on the host's load.
    const env = withFakes(blender, {
      FAKE_XVFB: 'slow',
      BLENDER_CLI_GUI_MEMORY_GB: '1',
      BLENDER_CLI_MEMORY_FLOOR_GB: '0',
    })
    const worker = Bun.spawn([process.execPath, entryPointPath('gui-worker'), path], { env })
    while (!existsSync(`${stopped.log}.xvfb`) && worker.exitCode === null)
      // oxlint-disable-next-line eslint/no-await-in-loop -- a poll: each look follows the last
      await Bun.sleep(10)
    worker.kill('SIGTERM')
    expect(await worker.exited).toBe(143)
  })
})
