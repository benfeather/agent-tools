// A `gui` call goes on as its Blender writes its status, its timers standing still.
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'

import { readJson } from '@agent-tools/engine-runtime'
import { watchReady } from '@agent-tools/engine-runtime/testing'
import { afterEach, expect, it, vi } from 'vitest'

import { checkout } from '../src/checkout.ts'
import { stopGui } from '../src/gui-process.ts'
import { launchGui } from '../src/gui.ts'
import { freePort, guiSession, replyOn } from './fake.ts'
import { reported, startAt, unhurriedS } from './gui-deadline.ts'

afterEach(() => {
  vi.useRealTimers()
})

it('a gui call goes on as its status file changes', async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  // It says it listens before anything answers on its port.
  const s = guiSession('deaf')
  const port = await freePort()
  const launched = launchGui(s, checkout(s.cwd), { port, timeoutS: unhurriedS })
  const { request } = await startAt(s, port, reported)
  const { status } = readJson<{ status: string }>(request)
  const { pid } = readJson<{ pid: number }>(status)
  const result = { pid, file: '', objects: 3, version: '5.1.1' }
  const server = await replyOn(port, `${JSON.stringify({ status: 'ok', result })}\0`)
  await watchReady(dirname(status))
  writeFileSync(status, readFileSync(status))
  expect(await launched).toMatchObject({ pid })
  vi.useRealTimers()
  await stopGui(s, port)
  server.close()
})
