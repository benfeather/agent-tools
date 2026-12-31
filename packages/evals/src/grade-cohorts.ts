import { checkedCohort } from './checked-cohort.ts'
import type { Cohort } from './cohort.ts'
import { type CohortGrading, type CohortRuns, gradeCohort } from './grade-cohort.ts'
import { inSequence } from './in-sequence.ts'
import { decidedByChecks } from './keep-rule.ts'
import type { StoredRun } from './read-runs.ts'
import { scheduleOf } from './run-schedule.ts'

/**
 * Groups runs into cohorts of one harness, model and effort, in the order each first ran.
 *
 * @param runs - Every run of the fixture.
 * @returns The cohorts.
 */
export function cohortsOf(runs: readonly StoredRun[]): CohortRuns[] {
  const cohorts = new Map<string, [StoredRun, ...StoredRun[]]>()
  for (const run of runs) {
    const { harness, model, effort } = run.record
    const key = JSON.stringify([harness, model, effort])
    const cohort = cohorts.get(key)
    if (cohort === undefined) cohorts.set(key, [run])
    else cohort.push(run)
  }
  return [...cohorts.values()]
}

/**
 * Finds a run's place among its condition's, in the order they started.
 *
 * @param run - The run.
 * @param cohort - Its cohort, in that order.
 * @returns The place, from 0.
 */
function placeOf(run: StoredRun, cohort: CohortRuns): number {
  const { condition } = run.record
  return cohort.filter(({ record }) => record.condition === condition).indexOf(run)
}

/**
 * Grades a fixture's runs, a cohort at a time, by whatever its keep rule says decides, on no more
 * runs than its schedule counts.
 *
 * @param runs - The runs.
 * @param grading - The fixture, labels and context.
 * @returns The cohorts' parts of the scorecard.
 * @throws EvalsError when a run's checks haven't run and can't.
 */
export function gradeCohorts(
  runs: readonly StoredRun[],
  grading: CohortGrading,
): Promise<Cohort[]> {
  const { keep } = grading.fixture
  return inSequence(cohortsOf(runs), async (cohort) => {
    if (decidedByChecks(keep)) return checkedCohort(cohort, grading)
    const schedule = scheduleOf(keep)
    if (schedule === undefined) return gradeCohort(cohort, grading)
    const [first, ...rest] = cohort
    const later = rest.filter((run) => placeOf(run, cohort) < schedule.runs)
    const graded = await gradeCohort([first, ...later], grading)
    return { ...graded, uncounted: rest.length - later.length }
  })
}
