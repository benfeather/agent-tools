import { join } from 'node:path'

import { answeredCosts, JUDGEMENT_LOG_FILE } from './judgement-log.ts'
import { WHY_LOG_FILE, whyCosts } from './why-log.ts'

/** Questions of one kind still to be put to a grader, and what sets their price. */
export interface AsksLeft {
  /** The most there can be. */
  readonly most: number
  /** What each recorded one cost in dollars, or null when nobody knows. */
  readonly costs: readonly (number | null)[]
}

/** What a proof's graders are still to be paid for. */
export interface GradingLeft {
  /** The judgements of two runs. */
  readonly judgements: AsksLeft
  /** The summaries of why one side was preferred, one a case at most. */
  readonly summaries: AsksLeft
}

/**
 * Finds what the graders of some fixtures cost so far.
 *
 * @param runsDir - The folder of runs.
 * @param names - The fixtures' names.
 * @returns What each answered judgement and each summary cost.
 */
export async function gradingCosts(
  runsDir: string,
  names: readonly string[],
): Promise<{ readonly [kind in keyof GradingLeft]: AsksLeft['costs'] }> {
  const inEach = async (
    file: string,
    read: (file: string) => Promise<(number | null)[]>,
  ): Promise<(number | null)[]> =>
    (await Promise.all(names.map((name) => read(join(runsDir, name, file))))).flat()
  const [judgements, summaries] = await Promise.all([
    inEach(JUDGEMENT_LOG_FILE, answeredCosts),
    inEach(WHY_LOG_FILE, whyCosts),
  ])
  return { judgements, summaries }
}
