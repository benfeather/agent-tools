import { SCHEDULE } from './run-schedule.ts'
import type { ConditionSummary } from './scorecard.ts'

/** A value of the condition's, then the same of its baseline. */
export type Both<T> = readonly [condition: T, baseline: T]

/** How often a check passed on each side. */
export interface CheckTally {
  readonly name: string
  readonly passed: Both<number>
  readonly runs: Both<number>
}

/**
 * Counts the runs a check passed on.
 *
 * @param summary - The runs' condition.
 * @param place - The check's place in the fixture.
 * @returns How many.
 */
export function passes(summary: ConditionSummary, place: number): number {
  return summary.checks.filter(({ results }) => results[place]?.passed === true).length
}

/**
 * Counts how often each check passed for two conditions.
 *
 * @param mine - The condition's summary.
 * @param base - Its baseline's.
 * @returns A tally per check, in the fixture's order.
 */
export function tallyChecks(mine: ConditionSummary, base: ConditionSummary): CheckTally[] {
  return (mine.checks[0]?.results ?? []).map(({ name }, place) => ({
    name,
    passed: [passes(mine, place), passes(base, place)],
    runs: [mine.checks.length, base.checks.length],
  }))
}

/**
 * Finds the checks that told two conditions apart, and so gave the margin.
 *
 * @param tallies - The tallies.
 * @returns Those that passed a different share of the two's runs.
 */
export function deciding(tallies: readonly CheckTally[]): CheckTally[] {
  return tallies.filter(({ passed, runs }) => passed[0] * runs[1] !== passed[1] * runs[0])
}

/**
 * Counts the runs a schedule added because the first ones disagreed.
 *
 * @param runs - Each condition's counted runs.
 * @returns How many are past the first {@link SCHEDULE.runs} of theirs.
 */
export function extraRuns(runs: readonly number[]): number {
  return runs.reduce((sum, each) => sum + Math.max(0, each - SCHEDULE.runs), 0)
}
