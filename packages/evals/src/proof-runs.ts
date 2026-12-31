import { join } from 'node:path'

import { checkOnce, type Checking } from './check-run.ts'
import type { RunRequest } from './describe-run.ts'
import { EvalsError } from './evals-error.ts'
import { assertNoneFailedEmpty } from './failed-runs.ts'
import { inSequence } from './in-sequence.ts'
import { decidedByChecks } from './keep-rule.ts'
import { readRunsSoFar, type RunsSoFar, type StoredRun } from './read-runs.ts'
import { assertRegistered, registrationOf } from './registration.ts'
import { type RunsWanted, SCHEDULE, scheduled } from './run-schedule.ts'

/** One condition's side of a case: what its runs are made with, and where they go. */
export interface CaseSide extends Omit<RunRequest, 'maxTurns'> {
  /** The digest of the proof's cases, as `poolDigest` gives it. */
  readonly pool: string
  /** What a run of it is made of, as `fingerprintOf` says it. */
  readonly fingerprint: string
}

/** A side's runs so far, and those its schedule still wants. */
export interface Standing extends RunsSoFar {
  readonly wanted: RunsWanted
}

/**
 * Refuses to count a run that isn't a repeat of what a side's runs are now, though it has the same
 * names: one made with other skills, stub tools or CLI version, or unsealed. Read wherever runs are,
 * so a stale one can't win from the proof's own folder or the shared one.
 *
 * @param side - The side.
 * @param runs - The runs recorded under its names.
 * @throws EvalsError `not-registered` when one was made for other cases or none, and
 *   `bad-condition` when it is no repeat.
 */
function assertRepeats(side: CaseSide, runs: readonly StoredRun[]): void {
  const stray = runs.find(({ record }) => record.pool !== side.pool)
  if (stray !== undefined) {
    throw new EvalsError(
      'not-registered',
      `${stray.dir} wasn't made for a proof of these cases as they are, so its result could have picked them: restore them, or prove in another runs folder`,
    )
  }
  const other = runs.find(
    ({ record }) => record.fingerprint !== side.fingerprint || record.sealed !== true,
  )
  if (other === undefined) return
  const why =
    other.record.fingerprint === side.fingerprint
      ? 'ran unsealed'
      : 'was made with other skills, instructions, stub tools or harness version than now'
  throw new EvalsError(
    'bad-condition',
    `${other.dir} ${why}, so it can't count toward ${side.condition.name}: prove in another runs folder, or under another name with --as`,
  )
}

/**
 * Finds where one side of a case stands on its schedule: two runs, and a third where the checks
 * decide and the two differ on one. A case its grader decides gets the two alone.
 *
 * @param side - The side.
 * @param context - What running a check reaches, for a run whose checks were cut short.
 * @returns The runs that count, those interrupted, and how many more are wanted.
 * @throws EvalsError `failed-run` when a run failed and changed nothing, `not-registered` when one
 *   was made under another version of the case, `bad-condition` when one isn't a repeat of what
 *   the side's runs are now, and as `checkOnce` does.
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
  assertRepeats(side, runs)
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
