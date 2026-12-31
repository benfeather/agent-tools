import { mean } from './averages.ts'
import { alphaOf, decidedByChecks, type KeepRule } from './keep-rule.ts'
import { type Contest, contestRuns, lowestP, pooledP, reversed } from './permutation-test.ts'
import { SCHEDULE, scheduled, scheduleOf } from './run-schedule.ts'
import type { ConditionSummary, RunChecks } from './scorecard.ts'

/**
 * The share of a condition's judgements, and of its baseline's, that must give a verdict before
 * the keep rule is applied. The pilot's healthy scorecards lost 1 judgement in 108; the one a
 * usage limit hit kept 5 and 11 of 54. A condition of 3 runs in a cohort of 3 conditions has 36
 * judgements, so this allows 3 unreadable, several times the healthy rate, and refuses scraps.
 */
export const MIN_READABLE_SHARE = 0.9

/** How one condition did against another. */
export interface Result {
  /** How far it is ahead: in score, or in check pass rate where the checks decide. */
  readonly margin: number
  /** What the permutation test relabels to say how likely chance is to put it there. */
  readonly contest: Contest
}

/**
 * Tells whether enough of a condition's judgements gave a verdict to judge it by.
 *
 * @param summary - The condition's summary.
 * @returns True when its readable share reaches {@link MIN_READABLE_SHARE}.
 */
function readableEnough(summary: ConditionSummary): boolean {
  const { judgements } = summary
  return judgements.total > 0 && judgements.readable / judgements.total >= MIN_READABLE_SHARE
}

/**
 * Says why a case can't be settled yet.
 *
 * @param runs - The runs its schedule wants, a phrase for each condition.
 * @returns The reason.
 */
function stillWanted(runs: readonly string[]): string {
  return `scheduled runs still to be made: ${runs.join(', ')}`
}

/**
 * Sets two conditions against each other by the judgements between them.
 *
 * @param one - A condition's summary.
 * @param other - The summary it is measured against.
 * @param schedule - The runs each needs, or undefined for any number.
 * @returns The result, or why there is none.
 */
function byGrader(
  one: ConditionSummary,
  other: ConditionSummary,
  schedule: ReturnType<typeof scheduleOf>,
): Result | { readonly withheld: string } {
  const wanting = [one, other].flatMap(({ condition, runs }) =>
    runs >= (schedule?.runs ?? 0) ? [] : [`${(schedule?.runs ?? 0) - runs} more of ${condition}`],
  )
  if (wanting.length > 0) return { withheld: stillWanted(wanting) }
  const short = [one, other].filter((each) => !readableEnough(each))
  if (short.length > 0) {
    const counts = short.map(
      ({ condition, judgements }) => `${condition} ${judgements.readable} of ${judgements.total}`,
    )
    return {
      withheld: `too few readable judgements (${counts.join(', ')}); needs ${MIN_READABLE_SHARE * 100}%`,
    }
  }
  const won = one.winShares[other.condition]
  if (won === undefined) {
    return { withheld: `no readable judgement between ${one.condition} and ${other.condition}` }
  }
  const runs = [one.runs, other.runs] as const
  return { margin: 2 * won - 1, contest: { wins: won * runs[0] * runs[1], runs } }
}

/**
 * The share of a run's checks that passed.
 *
 * @param run - The run's results.
 * @returns The share.
 */
function passShare(run: RunChecks): number {
  return mean(run.results.map(({ passed }) => (passed ? 1 : 0)))
}

/**
 * The share of its checks each run that counts passed.
 *
 * @param summary - The condition's summary.
 * @returns The shares, in the order the runs started.
 */
function sharesOf(summary: ConditionSummary): number[] {
  const { counted } = scheduled(summary.checks, ({ results }) => results)
  return counted.map((run) => passShare(run))
}

/**
 * Sets two conditions against each other by their check pass rates. The margin reads every run
 * the schedule made; the contest reads only the first runs, whose number never depends on a
 * result, since a run added because two disagreed would let chance pass the test more often than
 * alpha.
 *
 * @param one - A condition's summary.
 * @param other - The summary it is measured against.
 * @returns The result, or whose scheduled runs are still to be made.
 */
function byChecks(
  one: ConditionSummary,
  other: ConditionSummary,
): Result | { readonly withheld: string } {
  const wanting = [one, other].flatMap(({ condition, checks }) => {
    const { missing } = scheduled(checks, ({ results }) => results)
    return missing === 0 ? [] : [`${missing} more of ${condition}`]
  })
  if (wanting.length > 0) {
    return { withheld: stillWanted(wanting) }
  }
  const [mine, base] = [sharesOf(one), sharesOf(other)]
  return {
    margin: mean(mine) - mean(base),
    contest: { outcomes: [mine.slice(0, SCHEDULE.runs), base.slice(0, SCHEDULE.runs)] },
  }
}

/**
 * Sets one condition against another, by whatever the keep rule says decides.
 *
 * @param one - The condition's summary.
 * @param other - The summary it is measured against.
 * @param rule - The keep rule.
 * @returns The result, or why there is none.
 */
export function resultOf(
  one: ConditionSummary,
  other: ConditionSummary,
  rule: Pick<KeepRule, 'by'>,
): Result | { readonly withheld: string } {
  return decidedByChecks(rule) ? byChecks(one, other) : byGrader(one, other, scheduleOf(rule))
}

/** How far one condition is ahead of another, and how likely chance is to put it there. */
export interface Lead {
  readonly margin: number
  readonly p: number
}

/** Each of two conditions' lead over the other, negative for the one behind. */
export interface Comparison {
  readonly lead: Lead
  readonly reverse: Lead
}

/**
 * Compares two conditions by what the rule says decides, unless their result can't be read, or
 * they have too few runs for even perfect separation to reach alpha.
 *
 * @param one - A condition's summary.
 * @param other - The summary it is measured against.
 * @param rule - The fixture's keep rule.
 * @returns Both leads, or why there are none.
 */
export function compare(
  one: ConditionSummary,
  other: ConditionSummary,
  rule: KeepRule,
): Comparison | { readonly withheld: string } {
  const result = resultOf(one, other, rule)
  if ('withheld' in result) return result
  const { margin, contest } = result
  const alpha = alphaOf(rule)
  const runs = contestRuns(contest)
  const lowest = lowestP(runs)
  if (lowest > alpha) {
    const counts = `${one.condition} ${runs[0]}, ${other.condition} ${runs[1]}`
    const reach = `p can reach ${lowest.toFixed(3)} at best, and must be at most ${alpha}`
    return { withheld: `too few runs (${counts}): ${reach}` }
  }
  return {
    lead: { margin, p: pooledP([contest]) },
    reverse: { margin: -margin, p: pooledP([reversed(contest)]) },
  }
}
