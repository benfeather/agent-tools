import { join } from 'node:path'

import type { GradingContext } from './grade-cohort.ts'
import { labelsOf } from './grade-fixture.ts'
import { graderLabel } from './judge-pairs.ts'
import { answeredCosts, JUDGEMENT_LOG_FILE, openJudgementLog } from './judgement-log.ts'
import { decidedByChecks } from './keep-rule.ts'
import { type PairChoice, pairsToJudge } from './pairs-to-judge.ts'
import type { StoredRun } from './read-runs.ts'
import { registrationOf } from './registration.ts'
import { SCHEDULE } from './run-schedule.ts'

/** Judgements still to be asked for, and what sets their price. */
export interface JudgementsLeft {
  /** The most there can be. */
  readonly most: number
  /** What each recorded one cost in dollars, or null when nobody knows. */
  readonly costs: readonly (number | null)[]
}

/** The pairs of runs a grader judges for a case it decides: every run of one side with each of the other's. */
export const PAIRS_A_CASE = SCHEDULE.runs ** 2

/** A case, and the runs of both its sides that count so far. */
export interface CaseRuns {
  readonly fixture: PairChoice['fixture']
  readonly runs: readonly StoredRun[]
}

/** Who judges a proof's pairs, and where its runs are. */
export interface Judging extends Pick<GradingContext, 'graderFor' | 'orders'> {
  readonly runsDir: string
  /** The harness the runs are made with. */
  readonly harness: string
}

/**
 * Counts the judgements a case still needs from its grader.
 *
 * @param one - The case.
 * @param judging - Who judges.
 * @returns How many, less those its log already answers.
 */
async function leftOf(one: CaseRuns, judging: Judging): Promise<number> {
  const { fixture, runs } = one
  const { graderFor, harness, runsDir } = judging
  const whole = runs.length === SCHEDULE.runs * 2
  const grader = graderLabel(graderFor(harness))
  const file = join(runsDir, fixture.name, JUDGEMENT_LOG_FILE)
  const log = await openJudgementLog(file, registrationOf(fixture))
  // Pairs of runs yet to be made were never judged in both orders, so nothing but a flag asks for two.
  const asked = whole ? judging.orders : (judging.orders ?? 'one')
  const showing = { fixture, labels: labelsOf(runs), log, grader }
  const { pairs, orders } = await pairsToJudge(runs, showing, asked)
  const answered = pairs.filter((pair) => log.recall({ grader, ...pair }) !== undefined).length
  return PAIRS_A_CASE * (orders === 'both' ? 2 : 1) - answered
}

/**
 * Counts the judgements a proof still needs, and finds what they cost so far.
 *
 * @param cases - The proof's cases.
 * @param judging - Who judges.
 * @returns The judgements; none when its checks decide every case.
 */
export async function judgementsLeft(
  cases: readonly CaseRuns[],
  judging: Judging,
): Promise<JudgementsLeft> {
  const graded = cases.filter(({ fixture }) => !decidedByChecks(fixture.keep))
  const [left, costs] = await Promise.all([
    Promise.all(graded.map((each) => leftOf(each, judging))),
    Promise.all(
      graded.map(({ fixture }) =>
        answeredCosts(join(judging.runsDir, fixture.name, JUDGEMENT_LOG_FILE)),
      ),
    ),
  ])
  return { most: left.reduce((sum, each) => sum + each, 0), costs: costs.flat() }
}
