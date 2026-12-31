import { type CheckTally, deciding, extraRuns, passes } from './check-tally.ts'
import type { Cohort } from './cohort.ts'
import { dollars } from './format-cost.ts'
import type { PooledCohort } from './pool.ts'
import { type RunCost, totalCost } from './run-cost.ts'
import { SCHEDULE } from './run-schedule.ts'
import type { ConditionSummary } from './scorecard.ts'

/** What p means where checks decide. */
export const CHECKED_P = `p: the share of ways to relabel each case's first ${SCHEDULE.runs} runs of a condition, within the case alone, that put one as far ahead; a third run, made ${SCHEDULE.oneMore}, moves the margin and not p.`

/**
 * Says what runs cost, and for how many that isn't known.
 *
 * @param cost - The cost.
 * @returns The text, such as `$1.20, and an unknown cost for 1 run`.
 */
function costText(cost: RunCost): string {
  const { usd, unknown } = cost
  const missing = `an unknown cost for ${unknown} run${unknown === 1 ? '' : 's'}`
  if (unknown === 0) return dollars(usd)
  return usd === 0 ? missing : `${dollars(usd)}, and ${missing}`
}

/**
 * Says how many runs counted, and how many of them the schedule added.
 *
 * @param runs - Each condition's counted runs.
 * @returns The text, such as `21 runs, 1 of them a third since two disagreed`.
 */
function runsText(runs: readonly number[]): string {
  const all = runs.reduce((sum, each) => sum + each, 0)
  const extra = extraRuns(runs)
  return extra === 0 ? `${all} runs` : `${all} runs, ${extra} of them a third since two disagreed`
}

/**
 * Tables how often each check passed for each condition.
 *
 * @param conditions - The cohort's summaries.
 * @returns Markdown lines.
 */
function checkTable(conditions: readonly ConditionSummary[]): string[] {
  const names = conditions[0]?.checks[0]?.results.map(({ name }) => name) ?? []
  return [
    `| Check passed | ${conditions.map(({ condition }) => condition).join(' | ')} |`,
    `| --- |${' --- |'.repeat(conditions.length)}`,
    ...names.map(
      (name, place) =>
        `| ${name} | ${conditions.map((each) => `${passes(each, place)} of ${each.runs}`).join(' | ')} |`,
    ),
  ]
}

/**
 * Formats what a cohort its checks alone settle rests on: each check's passes, the runs and what
 * they cost.
 *
 * @param cohort - The cohort.
 * @returns Markdown lines.
 */
export function checkedLines(cohort: Cohort): string[] {
  const { conditions, uncounted = 0 } = cohort
  const costs = conditions.map(({ condition, cost }) => `${condition} ${costText(cost)}`)
  return [
    `- ${runsText(conditions.map(({ runs }) => runs))}. Cost: ${costs.join('; ')}`,
    ...(uncounted === 0
      ? []
      : [`- ${uncounted} more made than the schedule asks for, which count for nothing`]),
    '',
    ...checkTable(conditions),
  ]
}

/**
 * Says how a check came out on the two sides.
 *
 * @param tally - The check's tally.
 * @returns The text, such as `asks first (2 of 2 against 0 of 2)`.
 */
function tallyText(tally: CheckTally): string {
  const { name, passed, runs } = tally
  return `${name} (${passed[0]} of ${runs[0]} against ${passed[1]} of ${runs[1]})`
}

/**
 * Formats what a pool rests on where checks decide: the checks that told the two conditions
 * apart, the runs, and what they cost.
 *
 * @param cohort - The pooled cohort.
 * @param names - The condition and its baseline.
 * @returns Markdown lines.
 */
export function decidingLines(cohort: PooledCohort, names: readonly [string, string]): string[] {
  const { fixtures } = cohort
  const checked = fixtures.flatMap(({ fixture, checks }) =>
    checks === undefined ? [] : [{ fixture, checks, decided: deciding(checks) }],
  )
  if (checked.length === 0) return []
  const level = checked.filter(({ decided }) => decided.length === 0)
  const mine = totalCost(fixtures.map(({ cost }) => cost[0]))
  const base = totalCost(fixtures.map(({ cost }) => cost[1]))
  return [
    `- ${runsText(fixtures.flatMap(({ runs }) => runs))}. Cost: ${names[0]} ${costText(mine)}; ${names[1]} ${costText(base)}`,
    '',
    `### Checks that decided\n\nPasses for ${names.join(' against ')}, for each check that told them apart:\n`,
    ...checked.flatMap(({ fixture, decided }) =>
      decided.map((tally) => `- ${fixture}: ${tallyText(tally)}`),
    ),
    ...(level.length === 0
      ? []
      : [`- No check told them apart: ${level.map(({ fixture }) => fixture).join(', ')}`]),
  ]
}
