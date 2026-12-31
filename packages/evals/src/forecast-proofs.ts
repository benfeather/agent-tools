import { join } from 'node:path'

import { answeredCosts, JUDGEMENT_LOG_FILE } from './judgement-log.ts'
import { PAIRS_A_CASE } from './judgements-left.ts'
import { proofForecast, proofRuns, type ProofsSize } from './proof-forecast.ts'
import { foldersIn, readRunsSoFar, type RunsSoFar, type StoredRun } from './read-runs.ts'

/**
 * Names the harness, model and effort a run was made with.
 *
 * @param run - The run.
 * @returns The names.
 */
function madeWith(run: StoredRun): string {
  const { harness, model, effort } = run.record
  return `${harness} ${model} (${effort})`
}

/**
 * Picks out the runs of decision cases, which a cap marks: a whole task's cost sets no price for one.
 *
 * @param runs - The runs.
 * @returns Those held to a cap.
 */
function capped(runs: readonly StoredRun[]): StoredRun[] {
  return runs.filter(({ record }) => record.cap !== undefined)
}

/**
 * Forecasts a set of proofs from the decision cases recorded so far, for each harness, model and
 * effort they were run with.
 *
 * @param runsDir - The folder of runs, one subfolder per fixture.
 * @param size - How many proofs, of how many cases each, and how many of those a grader decides.
 * @returns A line per harness, model and effort, or one saying that nothing sets a price.
 * @throws EvalsError `bad-run` when a subfolder's subfolder is not a run folder.
 */
export async function forecastProofs(runsDir: string, size: ProofsSize): Promise<string> {
  const { proofs, cases, graded } = size
  const names = await foldersIn(runsDir)
  const found = await Promise.all(names.map((name) => readRunsSoFar(join(runsDir, name))))
  const recorded: RunsSoFar = {
    runs: found.flatMap(({ runs }) => capped(runs)),
    interrupted: found.flatMap(({ interrupted }) => capped(interrupted)),
  }
  const interrupted = Map.groupBy(recorded.interrupted, madeWith)
  const wanted = proofRuns(size)
  const costs = await Promise.all(
    names.map((name) => answeredCosts(join(runsDir, name, JUDGEMENT_LOG_FILE))),
  )
  // `prove` asks for one order unless told otherwise.
  const judgements = { most: proofs * graded * PAIRS_A_CASE, costs: costs.flat() }
  const lines = [...Map.groupBy(recorded.runs, madeWith)].map(
    ([kind, runs]) =>
      `${kind}: ${proofForecast(wanted, { runs, interrupted: interrupted.get(kind) ?? [] }, judgements)}`,
  )
  const deciders =
    graded === 0
      ? 'all decided by their checks, so no judgements (--graded says how many a grader decides)'
      : `${graded} of them decided by a grader`
  const head = `${proofs} proofs of ${cases} cases each, ${deciders}, two conditions a case`
  return lines.length === 0
    ? `${head}: ${proofForecast(wanted, recorded, judgements)}`
    : [`${head}:`, ...lines].join('\n')
}
