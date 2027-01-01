import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { afterEach, describe, expect, it } from 'vitest'

import { readRuns } from '../src/read-runs.ts'
import { summarise } from '../src/scorecard.ts'
import { type FakeRun, writeFakeRuns } from './fake-runs.ts'
import { loadGreet } from './harness-fixtures.ts'

let work = ''

afterEach(async () => {
  await rm(work, { recursive: true, force: true })
})

describe('a run with an unknown turn count', () => {
  it('is left out of the median and named, as are older runs that recorded a number', async () => {
    work = await mkdtemp(join(tmpdir(), 'evals-turns-'))
    const { fixture } = await loadGreet()
    const run: FakeRun = { condition: 'mine', diff: '' }
    await writeFakeRuns(work, fixture, [
      { ...run, turns: 6 },
      // A limited run's count comes from the agent's log, so it stands.
      { ...run, turns: 4, completed: false, capped: true },
      { ...run, turns: null, completed: false },
      // As older runners recorded incomplete transcripts: Claude's and Grok's, then Codex's.
      { ...run, turns: 0, completed: false },
      { ...run, turns: 1, completed: false },
    ])
    const runs = await readRuns(join(work, fixture.name))
    const [summary] = summarise(
      runs.map((stored) => ({ run: stored, checks: [] })),
      [],
    )
    expect(summary).toMatchObject({ medianTurns: 5, unknownTurns: 3 })
  })
})
