import { writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { afterEach, expect, it } from 'vitest'

import { Job } from '../src/index.ts'
import { cancelRequest, readCancelRequest } from '../src/job-cancellation.ts'
import { stopSignal } from '../src/slots.ts'
import { staleHeartbeat } from '../src/stale-heartbeat.ts'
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

it('a cancel request of an unknown shape, or torn, still asks the job to stop', () => {
  const ws = scratch()
  writeFileSync(cancelRequest(ws.root), '"stop"')
  expect(readCancelRequest(ws.root)).toEqual({})
  writeFileSync(cancelRequest(ws.root), '{')
  expect(readCancelRequest(ws.root)).toEqual({})
})

it("a heartbeat that can't be looked at is never stale", () => {
  const file = join(scratch().root, 'file')
  writeFileSync(file, '')
  expect(staleHeartbeat(join(file, 'beat'), Number.POSITIVE_INFINITY)).toBe(false)
})

it('a launch in a job stops with the job or its caller', () => {
  const ws = scratch()
  const job = new Job(ws, 'render', {})
  closing.push(() => {
    job.finish('passed', null)
  })
  const caller = new AbortController()
  const stop = stopSignal([caller.signal], job.directory)
  job.cancel()
  expect(stop.aborted).toBe(true)
})
