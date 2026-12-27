import { describe, expect, it } from 'vitest'

import type { Scorecard } from '../src/cohort.ts'
import { formatPool } from '../src/format-pool.ts'
import { poolScorecards } from '../src/pool.ts'
import { cohortWinning, RULE, scorecardOf } from './pooling.ts'

/**
 * Pools scorecards and formats the pool.
 *
 * @param scorecards - The scorecards.
 * @returns The report.
 */
function reportOf(...scorecards: readonly Scorecard[]): string {
  return formatPool(poolScorecards(scorecards, 'mine', RULE))
}

const STRONG = scorecardOf({ fixture: 'strong', conditions: cohortWinning(6, 36) })
const LEVEL = scorecardOf({ fixture: 'level', conditions: cohortWinning(5, 12) })
const FAILING = scorecardOf({ fixture: 'failing', conditions: cohortWinning(6, 0) })

describe('formatPool', () => {
  it('gives each fixture a row and the pool one, with the runs added up', () => {
    const report = reportOf(STRONG, LEVEL)
    expect(report).toMatch(/^\| strong \| 6 \/ 6 \| 1\.00 \/ 0\.00 \| 1\.00 \|.*\| keep \|$/mu)
    expect(report).toMatch(/^\| level \| 5 \/ 5 \| 0\.48 \/ 0\.52 \| -0\.04 \|.*\| cut \|$/mu)
    expect(report).toMatch(
      /^\| \*\*Pooled\*\* \| 11 \/ 11 \| 0\.74 \/ 0\.26 \| 0\.48 \|.*keep \|$/mu,
    )
  })

  it('says which fixture carries the result, and what the rest would do', () => {
    expect(reportOf(STRONG, LEVEL)).toMatch(/strong carries the result.*would not lead/u)
    const strong = { ...STRONG, fixture: 'stronger' }
    expect(reportOf(STRONG, strong, FAILING)).toMatch(/failing carries the result.*would be kept/u)
    expect(reportOf(STRONG, strong)).not.toContain('carries the result')
  })

  it('names the fixtures whose checks were amended and whose grader stopped', () => {
    const amended = {
      ...STRONG,
      rechecks: [{ amendment: null, runs: ['a run'], unrecorded: 0, changed: [] }],
    }
    const stopped = scorecardOf({
      fixture: 'level',
      conditions: cohortWinning(6, 18),
      cohort: { stopped: 'usage limit' },
    })
    const report = reportOf(amended, stopped)
    expect(report).toMatch(/amended or replayed after the runs in strong:/u)
    expect(report).toMatch(/grader stopped on level/u)
    expect(reportOf(STRONG, LEVEL)).not.toMatch(/amended|stopped/u)
  })
})
