import { join } from 'node:path'

import { checkOnce, type Checking } from './check-run.ts'
import type { RunRequest } from './describe-run.ts'
import { assertNoneFailedEmpty } from './failed-runs.ts'
import { inSequence } from './in-sequence.ts'
import { decidedByChecks } from './keep-rule.ts'
import { readRunsSoFar, type RunsSoFar, type StoredRun } from './read-runs.ts'
import { assertRegistered, registrationOf } from './registration.ts'
import { type RunsWanted, SCHEDULE, scheduled } from './run-schedule.ts'
import { assertSameCondition } from './same-condition.ts'

/** One condition's side of a case: what its runs are made with, and where they go. */
export type CaseSide = Omit<RunRequest, 'maxTurns'>

/** A side's runs so far, and those its schedule still wants. */
export interface Standing extends RunsSoFar {
  readonly wanted: RunsWanted
}

/**
 * Finds where one side of a case stands on its schedule: two runs, and a third where the checks
 * decide and the two differ on one. A case its grader decides gets the two alone.
 *
 * @param side - The side.
 * @param context - What running a check reaches, for a run whose checks were cut short.
 * @returns The runs that count, those interrupted, and how many more are wanted.
 * @throws EvalsError `failed-run` when a run failed and changed nothing, `not-registered` when one
 *   was made under another version of the case, `bad-condition` when one was made under another
 *   version of the condition, and as `checkOnce` does.
 */
export async function standingOf(side: CaseSide, context: Checking['context']): Promise<Standing> {
  const { fixture, condition, harness, tier, effort, runsDir } = side
  const dir = join(runsDir, fixture.name)
  const isSide = ({ record }: StoredRun): boolean =>
    record.condition === condition.name &&
    record.harness === harness.name &&
    record.model === harness.models[tier] &&
    record.effort === effort
  const found = await readRunsSoFar(dir)
  const runs = found.runs.filter(isSide)
  const interrupted = found.interrupted.filter(isSide)
  assertNoneFailedEmpty(runs, dir)
  assertRegistered(fixture, runs)
  assertSameCondition(condition, runs)
  if (!decidedByChecks(fixture.keep)) {
    const missing = Math.max(0, SCHEDULE.runs - runs.length)
    return { runs, interrupted, wanted: { runs: missing, most: missing } }
  }
  const checking = { registration: registrationOf(fixture), context }
  const checked = await inSequence(runs, async (run) => ({
    run,
    pass: await checkOnce(fixture, run, checking),
  }))
  const { counted, missing } = scheduled(checked, ({ pass }) => pass.results)
  const most = runs.length < SCHEDULE.runs ? missing + 1 : missing
  return { runs: counted.map(({ run }) => run), interrupted, wanted: { runs: missing, most } }
}
