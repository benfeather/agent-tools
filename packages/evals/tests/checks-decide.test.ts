import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { gradeFixture } from '../src/grade-fixture.ts'
import type { Fixture } from '../src/load-fixture.ts'
import { fakeGradingContext, inProcessExec } from './fake-grader.ts'
import { writeFakeRuns } from './fake-runs.ts'
import { loadGreet } from './harness-fixtures.ts'
import { poolRegistered } from './registered.ts'

/** Grades with a grader that must never be asked. */
const context = fakeGradingContext(
  () => {
    throw new Error('a grader was asked')
  },
  undefined,
  inProcessExec,
)

/** How a run's one check came out. */
type Outcome = 'pass' | 'fail'

const CHECK = 'asks first'

let runsDir = ''

beforeEach(async () => {
  runsDir = await mkdtemp(join(tmpdir(), 'evals-checks-'))
})

afterEach(async () => {
  await rm(runsDir, { recursive: true, force: true })
})

/**
 * Records a case its checks decide.
 *
 * @param name - The case's name.
 * @param mine - How the condition's runs came out, in the order they were made.
 * @param none - How the baseline's did.
 * @param dir - Where the runs go.
 * @returns The case.
 */
async function recorded(
  name: string,
  mine: readonly Outcome[],
  none: readonly Outcome[],
  dir = runsDir,
): Promise<Fixture> {
  const { fixture: greet } = await loadGreet()
  const fixture: Fixture = {
    ...greet,
    name,
    checks: [{ name: CHECK, run: 'false' }],
    keep: { baseline: 'none', margin: 0.25, by: 'checks' },
  }
  const runsOf = (condition: string, outcomes: readonly Outcome[]) =>
    outcomes.map((outcome) => {
      const passed = outcome === 'pass'
      const results = [{ name: CHECK, passed, exitCode: passed ? 0 : 1 }]
      return { condition, diff: '', costUsd: 0.5, results }
    })
  await writeFakeRuns(dir, fixture, [...runsOf('mine', mine), ...runsOf('none', none)])
  return fixture
}

describe('a case its checks decide', () => {
  it('keeps a skill on check passes alone, over cases too small to settle it singly', async () => {
    const cases = [
      await recorded('one', ['pass', 'pass'], ['fail', 'fail']),
      await recorded('two', ['pass', 'pass'], ['fail', 'fail']),
    ]
    const { pool, report } = await poolRegistered(cases, { runsDir, context })
    expect(pool.cohorts[0]?.verdict).toMatchObject({ margin: 1, keep: true })
    expect(pool.cohorts[0]?.verdict.p).toBeCloseTo(1 / 36, 12)
    expect(report).toContain(`one: ${CHECK} (2 of 2 against 0 of 2)`)
    expect(report).toContain('8 runs')
    expect(report).toContain('mine $2.00; none $2.00')
  })
  it('says which run is missing once two disagree, and settles nothing until it is made', async () => {
    const cases = [
      await recorded('steady', ['pass', 'pass'], ['fail', 'fail']),
      await recorded('split', ['pass', 'fail'], ['fail', 'fail']),
    ]
    const { pool } = await poolRegistered(cases, { runsDir, context })
    expect(pool.cohorts[0]?.verdict).toMatchObject({
      keep: null,
      withheld: expect.stringMatching(/split.*1 more of mine/u),
    })
  })

  it('lets a third run move the margin but not p', async () => {
    const settledWith = async (third: Outcome) => {
      const dir = join(runsDir, third)
      const cases = [
        await recorded('steady', ['pass', 'pass'], ['fail', 'fail'], dir),
        await recorded('split', ['pass', 'fail', third], ['fail', 'fail'], dir),
      ]
      const { pool } = await poolRegistered(cases, { runsDir: dir, context })
      return pool.cohorts[0]?.verdict
    }
    const [up, down] = [await settledWith('pass'), await settledWith('fail')]
    expect(up?.margin).toBeCloseTo((1 + 2 / 3) / 2, 12)
    expect(down?.margin).toBeCloseTo((1 + 1 / 3) / 2, 12)
    // One pass of four in `split` lands with `mine` in 3 of the 6 relabellings, beside 1 of 6.
    expect(up?.p).toBeCloseTo(1 / 12, 12)
    expect(down?.p).toBe(up?.p)
  })

  it('counts no run past its schedule, so more can’t be made until the result pleases', async () => {
    const fixture = await recorded('padded', ['fail', 'fail', 'pass', 'pass'], ['fail', 'fail'])
    const { scorecard } = await gradeFixture(fixture, runsDir, context)
    expect(scorecard.cohorts[0]).toMatchObject({
      uncounted: 2,
      conditions: [{ runs: 2, checkPassRate: 0 }, { runs: 2 }],
    })
  })
})
