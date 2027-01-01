import { HARNESSES } from './harnesses/all.ts'

/** What names a run. */
export interface LabelledRun {
  /** Its folder's name. */
  readonly id: string
  readonly record: {
    readonly harness: string
    readonly model: string
    readonly skills: readonly string[]
  }
}

/**
 * Lists what would tell a grader which run it reads: its folder's name, its harness and model, and
 * its skills, also as the harness spells them where that differs.
 *
 * @param run - The run.
 * @returns The labels.
 */
export function runLabels(run: LabelledRun): string[] {
  const { harness, model, skills } = run.record
  const spelled = HARNESSES.get(harness)?.skillMention.spelled
  const spellings = spelled === undefined ? [] : skills.map((skill) => spelled(skill))
  return [run.id, harness, model, ...skills, ...spellings]
}

/**
 * Everything a run's diff could hold that names the run: folder names, harnesses, models and
 * skills. A condition's own name is left out: the agent is never told it, and `none` and
 * `current` are ordinary words in code.
 *
 * @param runs - Every run of the fixture.
 * @returns The labels.
 */
export function labelsOf(runs: readonly LabelledRun[]): string[] {
  return [...new Set(runs.flatMap((run) => runLabels(run)))]
}
