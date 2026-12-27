import { afterEach, expect, it, vi } from 'vitest'

import { parseArguments, runCommandLine, type RunOperation } from '../../src/core/command.ts'
import { type Operation } from '../../src/core/operations.ts'
import { loadOperations } from '../../src/registry.ts'
import { defined } from '../support/fixtures.ts'

await loadOperations()
await import('../../src/extensions/merge/index.ts')

afterEach(() => {
  vi.restoreAllMocks()
})

/**
 * Routes `argv` through the command tree; returns the operation it ran, its arguments and usage.
 * @param argv - The command line's arguments.
 * @returns What it gives.
 */
async function route(argv: readonly string[]) {
  const calls: { op: Operation; name: string; args: readonly string[]; usage: string }[] = []
  const run: RunOperation = async (op, args, usage) => {
    calls.push({ op, name: op.name, args, usage: usage() })
  }
  const log = vi.spyOn(console, 'log').mockImplementation(() => {})
  await runCommandLine(argv, run, [])
  return { calls, printed: log.mock.calls.map((call) => call.join(' ')).join('\n') }
}

it('an operation runs with its own arguments and can render its usage', async () => {
  const { calls } = await route(['scenario', 'run', 'smoke', '--plan'])
  expect(calls).toMatchObject([{ name: 'scenario run', args: ['smoke', '--plan'] }])
  expect(defined(calls[0]).usage).toContain('--plan')
})

it('a command that owns a subcommand keeps its file arguments unless one is named', async () => {
  expect((await route(['format', 'notes.md'])).calls).toMatchObject([
    { name: 'format', args: ['notes.md'] },
  ])
  expect((await route(['format', 'comments', 'a.gd'])).calls).toMatchObject([
    { name: 'format comments', args: ['a.gd'] },
  ])
})

it('merge check takes the branch and its evidence as words, and no PR field', async () => {
  const argv = ['merge', 'check', 'twin-268-woods', '.tmp/twin-268', '--into', 'spec', '--smoke']
  const { calls } = await route(argv)
  expect(calls).toMatchObject([{ name: 'merge check', args: argv.slice(2) }])
  expect(parseArguments(defined(calls[0]).op, defined(calls[0]).args)).toEqual({
    branch: 'twin-268-woods',
    evidence: ['.tmp/twin-268'],
    into: 'spec',
    smoke: true,
  })
  const { usage } = defined((await route(['merge', 'check', '--help'])).calls[0])
  expect(usage).not.toMatch(/--(summary|before|after|playtest|door|closes|title)\b/u)
})
