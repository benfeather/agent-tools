import type { KeepRule } from './keep-rule.ts'
import type { CheckResult } from './run-checks.ts'

/**
 * How many runs of each condition settle a case. It is part of the case's
 * registration, so it is fixed before the first run.
 */
export const SCHEDULE = {
  /** The runs every condition gets, which alone give the p-value. */
  runs: 2,
  /** When it gets one more, which moves the margin but not the p-value. */
  oneMore: 'when the two differ on a check',
} as const

/**
 * How many runs settle a case whose keep rule says who decides. One its grader decides gets the
 * first runs alone, since a grader's verdicts can't say which two runs disagree.
 *
 * @param rule - The keep rule.
 * @returns The schedule, or undefined for a rule that leaves the number of runs to its caller.
 */
export function scheduleOf(
  rule: Pick<KeepRule, 'by'>,
): typeof SCHEDULE | Pick<typeof SCHEDULE, 'runs'> | undefined {
  if (rule.by === undefined) return undefined
  return rule.by === 'checks' ? SCHEDULE : { runs: SCHEDULE.runs }
}

/** How many runs are wanted. */
export interface RunsWanted {
  readonly runs: number
  /** How many there will be should every condition's two runs disagree. */
  readonly most: number
}

/** A condition's runs of a case, as its schedule reads them. */
export interface Scheduled<T> {
  /** The runs that count, in the order they started. */
  readonly counted: readonly T[]
  /** How many more the schedule wants now; a second may differ from the first and want a third. */
  readonly missing: number
}

/**
 * Tells whether two runs came out differently on a check.
 *
 * @param one - A run's results.
 * @param other - The other's, of the same checks.
 * @returns True when they did.
 */
function differ(one: readonly CheckResult[], other: readonly CheckResult[]): boolean {
  return one.some(({ passed }, place) => passed !== other[place]?.passed)
}

/**
 * Finds which of a condition's runs count toward a case its checks decide, and how many are still
 * to be made. A run past those the schedule sets counts for nothing, so no run can be added until
 * the result pleases.
 *
 * @param runs - The condition's runs, in the order they started.
 * @param resultsOf - Reads a run's check results.
 * @returns The runs that count, and how many are missing.
 */
export function scheduled<T>(
  runs: readonly T[],
  resultsOf: (run: T) => readonly CheckResult[],
): Scheduled<T> {
  const [one, other, third] = runs
  if (one === undefined || other === undefined) {
    return { counted: runs, missing: SCHEDULE.runs - runs.length }
  }
  if (!differ(resultsOf(one), resultsOf(other))) return { counted: [one, other], missing: 0 }
  return third === undefined
    ? { counted: [one, other], missing: 1 }
    : { counted: [one, other, third], missing: 0 }
}
