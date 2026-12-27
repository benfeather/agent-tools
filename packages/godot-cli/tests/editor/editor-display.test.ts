// A worktree editor's private display, once its log is gone.
import { rmSync } from 'node:fs'

import { alive } from '@agent-tools/engine-runtime'
import { afterEach, expect, vi } from 'vitest'

import { workspace } from '../../src/core/context.ts'
import { managedProcesses, type ManagedProcess } from '../../src/editor/processes.ts'
import { machineDisplays } from '../../src/engine/x-display.ts'
import { editorProject, editorWorktree } from '../support/editor-project.ts'
import { defined, likeLinux, testLimitMs, unhurriedS } from '../support/fixtures.ts'
import { inProcess } from '../support/in-process.ts'

// A test that runs as on Linux (likeLinux) still finds its editors among this machine's processes
vi.mock('../../src/core/process-table.ts', async (load) => {
  const { machineProcesses } = await import('../support/machine-processes.ts')
  return machineProcesses(load)
})

const cleanup: (() => void)[] = []
afterEach(() => {
  for (const close of cleanup.splice(0).toReversed()) close()
})

/**
 * The display a private display's process was started on.
 * @param process - Its record.
 * @returns The display's number.
 */
const numberOf = (process: ManagedProcess): number => Number(process.command[1]?.slice(1))

likeLinux(
  'a private display whose log is gone is replaced, and each number given back',
  async () => {
    const { root, f } = editorProject((close) => {
      cleanup.push(close)
    }, {})
    const wt = editorWorktree(root, 'side', (close) => {
      cleanup.push(close)
    })
    const display = () =>
      defined(managedProcesses(workspace(wt)).find((p) => p.name === 'editor-display'))
    const start = await inProcess(wt, 'editor start', { timeout: unhurriedS }, f.env())
    expect(start.error).toBeNull()
    const old = display()
    rmSync(old.log)
    const input = { timeout: unhurriedS, grace: 5 }
    expect((await inProcess(wt, 'editor restart', input, f.env())).error).toBeNull()
    expect(alive(old.pid, old.identity)).toBe(false)
    expect(machineDisplays.holds(numberOf(old), old.pid)).toBe(false)
    const last = display()
    expect(machineDisplays.holds(numberOf(last), last.pid)).toBe(true)
    expect((await inProcess(wt, 'editor stop', { grace: 5 }, f.env())).error).toBeNull()
    expect(machineDisplays.holds(numberOf(last), last.pid)).toBe(false)
  },
  testLimitMs,
)
