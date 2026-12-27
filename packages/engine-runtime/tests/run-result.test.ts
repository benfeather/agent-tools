import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { appendFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { afterEach, expect, it, vi } from 'vitest'

import {
  fullOutput,
  requireSuccess,
  shortCommand,
  stopGroup,
  waitForLog,
  type ProcessResult,
} from '../src/index.ts'
import { steppedClock } from '../src/testing.ts'
import { checkout } from './fixtures.ts'

const closing: (() => void)[] = []
afterEach(() => {
  for (const close of closing.splice(0)) close()
})

/**
 * A scratch folder for one test.
 * @returns The folder.
 */
function folder(): string {
  const { ws, close } = checkout()
  closing.push(close)
  return ws.root
}

const result = (fields: Partial<ProcessResult> = {}): ProcessResult => ({
  command: ['godot', '--headless'],
  exitCode: 0,
  output: '\u001B[31mtail\u001B[0m',
  timedOut: false,
  log: null,
  ...fields,
})

it("reads a run's whole output from its log, else its captured tail, colours stripped", () => {
  const log = join(folder(), 'run.log')
  writeFileSync(log, '\u001B[32mwhole\u001B[0m log')
  expect(fullOutput(result({ log }))).toBe('whole log')
  expect(fullOutput(result())).toBe('tail')
  expect(fullOutput(result({ log: '' }))).toBe('tail')
  expect(fullOutput(result({ log: join(folder(), 'removed.log') }))).toBe('tail')
})

it('shortens a long command line to its ends, and keeps a short one whole', () => {
  const long = Array.from({ length: 40 }, (_, i) => `arg${String(i)}`)
  const short = shortCommand(long)
  expect(short.length).toBeLessThan(long.length)
  expect(short[0]).toBe('arg0')
  expect(short.at(-1)).toBe('arg39')
  expect(shortCommand(['godot', '--headless'])).toEqual(['godot', '--headless'])
})

it('passes a run that succeeded, and fails one that exited non-zero or timed out', () => {
  const ok = result()
  expect(requireSuccess(ok)).toBe(ok)
  expect(() => requireSuccess(result({ exitCode: 2 }))).toThrow(/godot exited 2/u)
  expect(() => requireSuccess(result({ timedOut: true }))).toThrow(/godot timed out/u)
})

it('waits for a line of a log as it grows, from a given line on', async () => {
  const log = join(folder(), 'server.log')
  closing.push(steppedClock())
  const first = waitForLog(log, /ready/u)
  writeFileSync(log, 'starting\nready on 1\n')
  await vi.advanceTimersByTimeAsync(1000)
  expect(await first).toBe('ready on 1')
  const second = waitForLog(log, /ready/u, { after: 2 })
  appendFileSync(log, 'ready on 2\n')
  await vi.advanceTimersByTimeAsync(1000)
  expect(await second).toBe('ready on 2')
})

it('reads a log rewritten shorter, or shorter than the line it starts from, from its start', async () => {
  const log = join(folder(), 'server.log')
  writeFileSync(log, 'one\n')
  expect(await waitForLog(log, /one/u, { after: 5 })).toBe('one')
  closing.push(steppedClock())
  writeFileSync(log, 'starting\nstill starting\n')
  const waiting = waitForLog(log, /ready/u, { after: 1 })
  writeFileSync(log, 'ready\n')
  await vi.advanceTimersByTimeAsync(1000)
  expect(await waiting).toBe('ready')
})

it('gives up on a log once its writer ends, at its deadline, or when aborted', async () => {
  const log = join(folder(), 'server.log')
  await expect(waitForLog(log, /ready/u, { ended: () => true })).rejects.toMatchObject({
    code: 'PROCESS_ENDED',
  })
  await expect(waitForLog(log, /ready/u, { timeoutMs: 0 })).rejects.toMatchObject({
    code: 'WAIT_TIMEOUT',
    retryable: true,
  })
  await expect(waitForLog(log, /ready/u, { signal: AbortSignal.abort() })).rejects.toThrow(
    /abort/iu,
  )
})

it("signals a run's group, and nothing once it is gone", async () => {
  const group = spawn('sleep', ['5'], { detached: true })
  const ended = once(group, 'exit')
  stopGroup(group)
  expect(await ended).toEqual([null, 'SIGTERM'])
  stopGroup(group)
  const failed = spawn('/nonexistent/program')
  failed.once('error', () => undefined)
  stopGroup(failed)
})
