import { join } from 'node:path'

import { failedEmpty } from './failed-runs.ts'
import { dollars } from './format-cost.ts'
import { answeredCosts, JUDGEMENT_LOG_FILE } from './judgement-log.ts'
import { readRunsSoFar } from './read-runs.ts'
import { priced, type Spend } from './spend.ts'

/** What is left of a cohort to pay for. */
export type CohortLeft = Pick<Spend, 'runs' | 'judgements'>

/**
 * Says what some runs or judgements will cost, and what sets the price.
 *
 * @param what - How many of which, such as `at most 36 judgements`.
 * @param usd - Their cost in dollars, or null when no recorded one says what it cost.
 * @param basis - The recorded ones that set the price.
 * @returns The text.
 */
function part(what: string, usd: number | null, basis: string): string {
  return usd === null
    ? `${what}, at an unknown cost (none is recorded here with its cost)`
    : `${what}, about ${dollars(usd)} at the mean of ${basis}`
}

/**
 * Prices what is left of a cohort by what the fixture's recorded runs and judgements cost, each at
 * the mean of its kind.
 *
 * @param dir - The fixture's folder of runs, which may not exist yet.
 * @param left - The runs to make and the most judgements to ask for.
 * @returns One line: the runs, the judgements, the total when there are both and each has a price, and how many recorded
 *   runs have no known cost, if any.
 * @throws EvalsError `bad-run` when a subfolder is not a run folder.
 */
export async function forecast(dir: string, left: CohortLeft): Promise<string> {
  const { runs: found, interrupted } = await readRunsSoFar(dir)
  // A usage limit stops an agent before it costs anything, which would drag the mean down.
  const runs = found.filter((run) => !failedEmpty(run))
  const judgements = await answeredCosts(join(dir, JUDGEMENT_LOG_FILE))
  const costs = { runs: runs.map(({ record }) => record.costUsd), judgements }
  const counts = [...Map.groupBy(runs, ({ record }) => record.condition)].map(
    ([condition, made]) => `${condition} ${made.length}`,
  )
  const runsUsd = priced(costs, { ...left, judgements: 0 }).usd
  const judgementsUsd = priced(costs, { ...left, runs: 0 }).usd
  const { usd } = priced(costs, left)
  const unknown = [...runs, ...interrupted].filter(
    ({ record }) => typeof record.costUsd !== 'number',
  ).length
  return [
    ...(left.runs === 0
      ? []
      : [part(`${left.runs} runs`, runsUsd, `those recorded (${counts.join(', ')})`)]),
    ...(left.judgements === 0
      ? []
      : [
          part(
            `at most ${left.judgements} judgements`,
            judgementsUsd,
            `the ${judgements.length} recorded`,
          ),
        ]),
    ...(usd === null || left.runs === 0 || left.judgements === 0 ? [] : [`${dollars(usd)} in all`]),
    ...(unknown === 0
      ? []
      : [
          `${unknown} recorded, such as a killed run, cost an amount nobody knows and set no price`,
        ]),
  ].join('; ')
}
