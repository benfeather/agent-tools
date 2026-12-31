import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { forecastProofs } from '../src/forecast-proofs.ts'
import type { Fixture } from '../src/load-fixture.ts'
import { type FakeRun, writeFakeRuns } from './fake-runs.ts'
import { GREET_FIX, loadGreet } from './harness-fixtures.ts'

let runsDir = ''
let fixture: Fixture

beforeEach(async () => {
  runsDir = await mkdtemp(join(tmpdir(), 'evals-proofs-'))
  ;({ fixture } = await loadGreet())
})

afterEach(async () => {
  await rm(runsDir, { recursive: true, force: true })
})

/**
 * A run of a decision case, half an hour long.
 *
 * @param condition - Its condition.
 * @param costUsd - What it cost, or undefined when nobody knows.
 * @returns The run.
 */
function ofCase(condition: string, costUsd?: number): FakeRun {
  return {
    condition,
    diff: GREET_FIX,
    capped: true,
    durationMs: 1_800_000,
    ...(costUsd === undefined ? {} : { costUsd }),
  }
}

describe('forecastProofs', () => {
  it('prices every condition of every case at two runs, and at most three', async () => {
    // `none` was run twice as often, and each condition still weighs the same: $0.20 a run.
    const runs = [ofCase('none', 0.1), ofCase('none', 0.1), ofCase('ours', 0.3)]
    await writeFakeRuns(runsDir, fixture, runs)
    const text = await forecastProofs(runsDir, { proofs: 2, cases: 5 })
    expect(text).toContain('40 runs, about $8.00 and 20.0 h')
    expect(text).toContain('60 runs, about $12.00 and 30.0 h')
  })

  it('sets no price by a whole task, nor by a run whose cost nobody knows, and counts that one', async () => {
    await writeFakeRuns(runsDir, fixture, [
      ofCase('none', 0.1),
      ofCase('none'),
      { condition: 'none', diff: GREET_FIX, costUsd: 5 },
    ])
    const text = await forecastProofs(runsDir, { proofs: 1, cases: 1 })
    expect(text).toContain('4 runs, about $0.40')
    expect(text).toMatch(/1 of the recorded cost an amount nobody knows/u)
  })

  it('says it has no price when no decision case was run', async () => {
    expect(await forecastProofs(runsDir, { proofs: 1, cases: 1 })).toMatch(/4 runs.*unknown cost/u)
  })
})
