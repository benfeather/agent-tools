import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { gradeFixture } from '../src/grade-fixture.ts'
import { judgementsLeft } from '../src/judgements-left.ts'
import { readRunsSoFar } from '../src/read-runs.ts'
import { fakeGradingContext } from './fake-grader.ts'
import { writeFakeRuns } from './fake-runs.ts'
import { GREET_FIX, loadGreet } from './harness-fixtures.ts'

let runsDir = ''

beforeEach(async () => {
  runsDir = await mkdtemp(join(tmpdir(), 'evals-left-'))
})

afterEach(async () => {
  await rm(runsDir, { recursive: true, force: true })
})

describe('judgementsLeft', () => {
  it('counts every pair a grader is still to judge, and none that its log answers', async () => {
    const { fixture: greet } = await loadGreet()
    const keep = { baseline: 'none', margin: 0.25, by: 'grader' as const }
    const fixture = { ...greet, keep }
    const context = fakeGradingContext()
    const left = async (orders: 'both' | undefined) => {
      const { runs } = await readRunsSoFar(join(runsDir, fixture.name))
      const judging = { graderFor: context.graderFor, orders, runsDir, harness: 'fake' }
      return (await judgementsLeft([{ fixture, runs }], judging)).most
    }
    expect(await left(undefined)).toBe(4)
    expect(await left('both')).toBe(8)
    const pair = ['mine', 'none'].map((condition) => ({ condition, diff: GREET_FIX }))
    await writeFakeRuns(runsDir, fixture, [...pair, ...pair])
    await gradeFixture(fixture, runsDir, { ...context, orders: undefined })
    expect(await left(undefined)).toBe(0)
    expect(await left('both')).toBe(4)
  })
})
