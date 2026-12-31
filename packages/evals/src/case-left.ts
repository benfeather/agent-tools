import { join } from 'node:path'

import type { GradingContext } from './grade-cohort.ts'
import { labelsOf } from './grade-fixture.ts'
import { graderLabel } from './judge-pairs.ts'
import { JUDGEMENT_LOG_FILE, openJudgementLog } from './judgement-log.ts'
import { type PairChoice, pairsToJudge } from './pairs-to-judge.ts'
import type { StoredRun } from './read-runs.ts'
import { registrationOf } from './registration.ts'
import { SCHEDULE } from './run-schedule.ts'
import { needsWhy } from './why.ts'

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
  /** The condition and its baseline. */
  readonly pair: readonly [string, string]
  /** The harness the runs are made with. */
  readonly harness: string
}

/** What one case still asks of its grader. */
export interface CaseLeft {
  readonly judgements: number
  readonly summaries: number
}

/**
 * Counts what a case still needs from its grader.
 *
 * @param one - The case.
 * @param judging - Who judges.
 * @returns The judgements its log doesn't answer, and the summary if there may be one to ask for.
 */
export async function leftOf(one: CaseRuns, judging: Judging): Promise<CaseLeft> {
  const { fixture, runs } = one
  const { graderFor, harness, runsDir, pair } = judging
  const whole = runs.length === SCHEDULE.runs * 2
  const grader = graderLabel(graderFor(harness))
  const file = join(runsDir, fixture.name, JUDGEMENT_LOG_FILE)
  const log = await openJudgementLog(file, registrationOf(fixture))
  // Pairs of runs yet to be made were never judged in both orders, so nothing but a flag asks for two.
  const asked = whole ? judging.orders : (judging.orders ?? 'one')
  const showing = { fixture, labels: labelsOf(runs), log, grader }
  const { pairs, orders } = await pairsToJudge(runs, showing, asked)
  const answered = pairs.flatMap((each) => {
    const verdict = log.recall({ grader, ...each })
    return verdict === undefined ? [] : [{ ...each, ...verdict }]
  })
  const judgements = PAIRS_A_CASE * (orders === 'both' ? 2 : 1) - answered.length
  if (judgements > 0) return { judgements, summaries: 1 }
  const conditionOf = new Map(runs.map(({ id, record }) => [id, record.condition]))
  const summed = await needsWhy(pair, answered, conditionOf, { grader, file })
  return { judgements, summaries: summed ? 1 : 0 }
}
