import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { gradeFixture } from '../src/grade-fixture.ts'
import { gradingLeft } from '../src/grading-left.ts'
import { readRunsSoFar } from '../src/read-runs.ts'
import { fakeGradingContext, PREFERRED } from './fake-grader.ts'
import { writeFakeRuns } from './fake-runs.ts'
import { GREET_FIX, loadGreet } from './harness-fixtures.ts'

let runsDir = ''

beforeEach(async () => {
  runsDir = await mkdtemp(join(tmpdir(), 'evals-left-'))
})

afterEach(async () => {
  await rm(runsDir, { recursive: true, force: true })
})

describe('gradingLeft', () => {
  it('counts every pair a grader is still to judge, and none that its log answers', async () => {
    const { fixture: greet } = await loadGreet()
    const keep = { baseline: 'none', margin: 0.25, by: 'grader' as const }
    const fixture = { ...greet, keep }
    const context = fakeGradingContext()
    const left = async (orders: 'both' | undefined) => {
      const { runs } = await readRunsSoFar(join(runsDir, fixture.name))
      const pair = ['mine', 'none'] as const
      const judging = { graderFor: context.graderFor, orders, runsDir, harness: 'fake', pair }
      const { judgements, summaries } = await gradingLeft([{ fixture, runs }], judging)
      return [judgements.most, summaries.most]
    }
    expect(await left(undefined)).toEqual([4, 1])
    expect(await left('both')).toEqual([8, 1])
    const pair = ['mine', 'none'].map((condition) => ({ condition, diff: GREET_FIX }))
    await writeFakeRuns(runsDir, fixture, [...pair, ...pair])
    await gradeFixture(fixture, runsDir, { ...context, orders: undefined })
    expect(await left(undefined)).toEqual([0, 0])
    expect(await left('both')).toEqual([4, 1])
  })

  it('counts the summary a preferred side still wants, until its log holds one', async () => {
    const { fixture: greet } = await loadGreet()
    const fixture = { ...greet, keep: { baseline: 'none', margin: 0.25, by: 'grader' as const } }
    const context = { ...fakeGradingContext(), orders: undefined }
    const pair = [
      { condition: 'mine', diff: GREET_FIX.replace('world}!"\n', `world}!" ${PREFERRED}\n`) },
      { condition: 'none', diff: GREET_FIX },
    ]
    await writeFakeRuns(runsDir, fixture, [...pair, ...pair])
    await gradeFixture(fixture, runsDir, context)
    const left = async () => {
      const { runs } = await readRunsSoFar(join(runsDir, fixture.name))
      const { graderFor } = context
      const sides = ['mine', 'none'] as const
      const judging = { graderFor, orders: undefined, runsDir, harness: 'fake', pair: sides }
      const { judgements, summaries } = await gradingLeft([{ fixture, runs }], judging)
      return [judgements.most, summaries.most]
    }
    expect(await left()).toEqual([0, 0])
    await rm(join(runsDir, fixture.name, 'whys.jsonl'))
    expect(await left()).toEqual([0, 1])
  })
})
