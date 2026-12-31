import type { ConditionChoice } from './build-condition.ts'
import { EFFORTS, type GradingFlags, gradingOptions, oneOf, TIERS } from './cli-options.ts'
import { EvalsError } from './evals-error.ts'
import { gradePool, sharedRule } from './grade-pool.ts'
import type { Harness } from './harness.ts'
import { loadFixture } from './load-fixture.ts'
import { recordedName } from './make-pilot-runs.ts'
import type { Pool } from './pool.ts'
import { makeProofRuns } from './prove.ts'
import type { RunReach } from './run-once.ts'

/** The `prove` command's flags. */
export interface ProveFlags extends ConditionChoice, GradingFlags {
  /** The cases' folders, split by commas. */
  readonly cases: string
  /** Where run folders go, one subfolder per case. */
  readonly runs: string
  readonly harness?: string | undefined
  readonly tier?: string | undefined
  readonly effort?: string | undefined
  readonly baselines?: string | undefined
}

/** What making a proof reaches. */
export interface ProveReach extends RunReach {
  /** Finds a harness by name, throwing when there is none. */
  readonly harnessNamed: (name: string) => Harness
}

/** What the `prove` command prints, and whether every grader it asked could answer. */
export interface ProveReport {
  readonly report: string
  readonly ok: boolean
}

/**
 * Tells whether every cohort of a pool was settled without its grader stopping.
 *
 * @param pool - The pool.
 * @returns True when none stopped.
 */
function noneStopped(pool: Pool): boolean {
  return pool.cohorts.every(({ stopped }) => stopped.length === 0)
}

/**
 * Proves a condition against its cases' baseline, as `skill-evals prove` does: makes the runs still
 * wanted, then gives one verdict over all the cases.
 *
 * @param flags - The flags' values.
 * @param reach - What making runs and grading them reaches.
 * @returns The report.
 * @throws UsageError when a flag's value is none it takes, EvalsError `bad-fixture` when a case
 *   doesn't say who decides or the cases can't be pooled, `bad-condition` when the condition is
 *   the baseline itself, and as `makeProofRuns` and `gradePool` do.
 */
export async function proveCommand(flags: ProveFlags, reach: ProveReach): Promise<ProveReport> {
  const { runs: runsDir, baselines, condition, plant, skills, commit, as, instruct } = flags
  const choice = { condition, plant, skills, commit, as, instruct }
  const harness = reach.harnessNamed(flags.harness ?? 'claude')
  const tier = oneOf('tier', flags.tier ?? 'standard', TIERS)
  const effort = oneOf('effort', flags.effort ?? 'medium', EFFORTS)
  const grading = gradingOptions(flags)
  const dirs = flags.cases.split(',')
  const cases = await Promise.all(dirs.map((dir) => loadFixture(dir, reach.context.exec)))
  const silent = cases.filter(({ keep }) => keep.by === undefined).map(({ name }) => name)
  if (silent.length > 0) {
    throw new EvalsError(
      'bad-fixture',
      `say who decides in the keep rule, "by": "checks" or "grader", of ${silent.join(', ')}`,
    )
  }
  const { baseline } = sharedRule(cases)
  const name = recordedName(choice)
  if (name === baseline) {
    throw new EvalsError('bad-condition', `${name} is the baseline, so there is nothing to prove`)
  }
  const made = { harness, tier, effort, runsDir }
  await makeProofRuns({ cases, choice, name, baseline, baselines, grading, ...made }, reach)
  const context = { ...reach.context, ...grading }
  const { pool, report } = await gradePool(cases, [name, baseline], { runsDir, context })
  return { report, ok: noneStopped(pool) }
}
