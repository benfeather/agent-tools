import { mkdtemp, readdir, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { gradePool } from '../src/grade-pool.ts'
import type { Fixture } from '../src/load-fixture.ts'
import { fakeGradingContext, fakeGrader, inProcessExec, PREFERRED } from './fake-grader.ts'
import { type FakeRun, writeFakeRuns } from './fake-runs.ts'
import { GREET_FIX, loadGreet } from './harness-fixtures.ts'
import { cutCase, eased, registerFake } from './registered.ts'

const PREFERRED_FIX = GREET_FIX.replace('world}!"\n', `world}!" ${PREFERRED}\n`)

const context = fakeGradingContext(() => fakeGrader(), undefined, inProcessExec)

let runsDir = ''

beforeEach(async () => {
  runsDir = await mkdtemp(join(tmpdir(), 'evals-exploratory-'))
})

afterEach(async () => {
  await rm(runsDir, { recursive: true, force: true })
})

/**
 * Records a case a grader decides, which prefers `mine` in every pair of the first two runs.
 *
 * @param name - The case's name.
 * @param more - Runs past those.
 * @param made - What differs in every run.
 * @returns The case.
 */
async function graded(
  name: string,
  more: readonly FakeRun[] = [],
  made: Partial<FakeRun> = {},
): Promise<Fixture> {
  const { fixture: greet } = await loadGreet()
  const keep = { baseline: 'none', margin: 0.25, by: 'grader' as const }
  const fixture: Fixture = { ...greet, name, keep }
  const pair = [
    { condition: 'mine', diff: PREFERRED_FIX, ...made },
    { condition: 'none', diff: GREET_FIX },
  ]
  await writeFakeRuns(runsDir, fixture, [...pair, ...pair, ...more])
  return fixture
}

/**
 * Pools cases and reads the verdict.
 *
 * @param cases - The cases.
 * @returns The pooled cohort.
 */
async function pooled(cases: readonly Fixture[]) {
  const { pool } = await gradePool(cases, ['mine', 'none'], { runsDir, context })
  return pool.cohorts[0]
}

describe('a pool of cases', () => {
  it('has a verdict as it was registered, and none with a case left out or added', async () => {
    const [one, two, three] = [await graded('one'), await graded('two'), await graded('three')]
    await registerFake(runsDir, [one, two])
    expect((await pooled([two, one]))?.verdict.keep).toBe(true)
    const report = join(runsDir, 'pool-mine-vs-none.md')
    const registered = await Bun.file(report).text()

    const fewer = await pooled([one])
    expect(fewer?.exploratory).toContain('without two')
    expect(fewer?.verdict).toMatchObject({ keep: null, p: null, margin: null })
    expect((await pooled([one, two, three]))?.exploratory).toContain('with the new three')
    expect(await Bun.file(report).text()).toBe(registered)
    expect(await readdir(runsDir)).toContain('pool-mine-vs-none-exploratory.md')
  })

  it('has no verdict when nothing was registered', async () => {
    const cases = [await graded('one'), await graded('two')]
    expect((await pooled(cases))?.verdict).toMatchObject({
      keep: null,
      withheld: expect.stringContaining('exploratory'),
    })
  })

  it('has no verdict when a run was made with other skills than registered', async () => {
    const cases = [await graded('one'), await graded('two', [], { fingerprint: 'edited' })]
    await registerFake(runsDir, cases)
    expect((await pooled(cases))?.exploratory).toMatch(/for the condition in two/u)
  })

  it('counts a grader’s first two runs a condition, so more can’t be made until it is pleased', async () => {
    const late = { condition: 'mine', diff: GREET_FIX }
    const cases = [await graded('one', [late, late]), await graded('two')]
    await registerFake(runsDir, cases)
    const cohort = await pooled(cases)
    expect(cohort?.fixtures.map(({ runs }) => runs)).toEqual([
      [2, 2],
      [2, 2],
    ])
    expect(cohort?.verdict.keep).toBe(true)
  })

  it('has no verdict once a losing case is cut from both the pool and its registration', async () => {
    const [won, lost] = [await graded('won'), await graded('lost')]
    const also = await graded('also')
    await registerFake(runsDir, [won, also, lost])
    await cutCase(runsDir, 'lost')
    const cohort = await pooled([won, also])
    expect(cohort?.verdict.keep).toBeNull()
    expect(cohort?.exploratory).toContain('made for other cases')
  })

  it('has no verdict once recheck has amended the checks it was registered with', async () => {
    const cases = [await graded('one'), await graded('two')]
    await registerFake(runsDir, cases)
    expect((await pooled(cases))?.verdict.keep).toBe(true)
    const cohort = await pooled(await eased(runsDir, cases))
    expect(cohort?.verdict.keep).toBeNull()
    expect(cohort?.exploratory).toMatch(/checks in one, two/u)
  })
})
