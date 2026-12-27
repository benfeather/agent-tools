import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { askChecksCommand } from '../src/ask-checks-command.ts'
import { graderInputsCommand } from '../src/grader-inputs-command.ts'
import { answering, inProcessExec } from './fake-grader.ts'
import { writeFakeRuns } from './fake-runs.ts'
import { GREET_FIX, loadGreet, TASKS } from './harness-fixtures.ts'

const GREET = join(TASKS, 'synthetic-greet')

let work = ''

beforeAll(async () => {
  work = await mkdtemp(join(tmpdir(), 'evals-fixture-tools-'))
})

afterAll(async () => {
  await rm(work, { recursive: true, force: true })
})

describe('ask-checks', () => {
  it('asks about a prepared worktree, and leaves out the checks a command settles', async () => {
    const fixture = join(work, 'synthetic-greet')
    await cp(GREET, fixture, { recursive: true })
    const json: object = JSON.parse(await readFile(join(GREET, 'fixture.json'), 'utf8'))
    const checks = [
      { name: 'runs', run: 'true' },
      { name: 'says why', of: 'REPLY.md', ask: ['Does it say why?'] },
    ]
    await writeFile(join(fixture, 'fixture.json'), JSON.stringify({ ...json, checks }))
    const worktree = join(work, 'outcome')
    await mkdir(worktree)
    await writeFile(join(worktree, 'REPLY.md'), 'Because it was wrong.')

    const { context, inputs } = answering([{ no: [] }, { no: [] }])
    const results: unknown = JSON.parse(await askChecksCommand(fixture, worktree, context))
    expect(results).toMatchObject([{ name: 'says why', passed: true }])
    expect(inputs[0]).toContain('Because it was wrong.')
  })
})

describe('grader-inputs', () => {
  it('gives a line for each pair of runs from different conditions', async () => {
    const { fixture } = await loadGreet()
    const runsDir = join(work, 'runs')
    await writeFakeRuns(runsDir, fixture, [
      { condition: 'none', diff: '' },
      { condition: 'mine', diff: GREET_FIX },
      { condition: 'mine', diff: GREET_FIX },
    ])
    const lines = (await graderInputsCommand(GREET, runsDir, inProcessExec)).trimEnd().split('\n')
    const pairs = lines.map((line): unknown => JSON.parse(line))
    expect(pairs).toHaveLength(2)
    for (const pair of pairs) {
      expect(pair).toMatchObject({
        a: expect.any(String),
        b: expect.any(String),
        input: expect.stringContaining('Hello'),
      })
    }
  })
})
