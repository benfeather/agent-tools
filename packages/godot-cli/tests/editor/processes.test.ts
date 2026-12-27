// What an editor's life rests on: a lease recovered from a reused pid, or given up on, a cancelled
// run that leaves no grandchild, and a log's last line.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { atomicJson, stamped, alive, run, waitForLog } from '@agent-tools/engine-runtime'
import { afterEach, expect, it } from 'vitest'
import { z } from 'zod'

import { lease } from '../../src/core/locks.ts'
import { fixture, until, waitLimitMs } from '../support/fixtures.ts'

const fixtures: ReturnType<typeof fixture>[] = []
afterEach(() => {
  for (const f of fixtures.splice(0)) f.close()
})
function setup() {
  const f = fixture()
  fixtures.push(f)
  return f
}

/**
 * The pid a child wrote to `file`, or 0 before it made the file or wrote into it.
 * @param file - The file.
 * @returns The pid a child wrote to `file`, or 0 before it made the file or wrote into it.
 */
function writtenPid(file: string): number {
  return existsSync(file) ? Number(readFileSync(file, 'utf8')) : 0
}
it('stale leases are recovered using owner process identity', async () => {
  const f = setup()
  const directory = join(f.ws.state, 'locks/editor')
  mkdirSync(directory, { recursive: true })
  atomicJson(
    join(directory, 'owner.json'),
    stamped({ pid: process.pid, identity: 'wrong-start-time', token: 'old', command: 'dead' }),
  )
  const release = await lease(directory, 'new')
  expect(
    z
      .looseObject({ command: z.string() })
      .parse(JSON.parse(readFileSync(join(directory, 'owner.json'), 'utf8'))).command,
  ).toBe('new')
  release()
})
it('waiting leases respect cancellation', async () => {
  const f = setup()
  const directory = join(f.ws.state, 'locks/editor')
  const release = await lease(directory, 'first')
  const controller = new AbortController()
  const waiting = lease(directory, 'second', controller.signal, waitLimitMs)
  setTimeout(() => {
    controller.abort()
  }, 60)
  await expect(waiting).rejects.toThrow('The operation was aborted')
  release()
})
it('cancellation stops owned grandchildren', async () => {
  const f = setup(),
    file = join(f.ws.root, 'child.pid')
  const controller = new AbortController()
  const task = run(
    [
      process.execPath,
      '-e',
      'const p=Bun.spawn(["sleep","60"]);await Bun.write(process.argv[1],String(p.pid));await p.exited',
      file,
    ],
    { cwd: f.ws.root, signal: controller.signal },
  )
  await until(() => writtenPid(file) > 0)
  const pid = writtenPid(file)
  controller.abort()
  await expect(task).rejects.toThrow('The operation was aborted')
  // alive counts a briefly unreaped zombie, which cannot execute code, as exited.
  await until(() => !alive(pid))
  expect(alive(pid)).toBe(false)
})

it('a log wait still matches a line its process wrote just before it ended', async () => {
  const f = setup(),
    log = join(f.ws.root, 'run.log')
  writeFileSync(log, 'starting\n')
  const lastWords = () => {
    writeFileSync(log, 'starting\nready\n')
    return true
  }
  expect(await waitForLog(log, /ready/u, { ended: lastWords })).toBe('ready')
})
