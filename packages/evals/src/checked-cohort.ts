import { checkOnce } from './check-run.ts'
import type { Cohort } from './cohort.ts'
import { compareCounts } from './compare-counts.ts'
import type { CohortGrading, CohortRuns } from './grade-cohort.ts'
import { inSequence } from './in-sequence.ts'
import { scheduled } from './run-schedule.ts'
import { keepVerdicts, summarise, tieVerdict } from './scorecard.ts'

/** What a cohort says graded it when no model did. */
export const CHECKS_ALONE = 'its checks alone'

/**
 * Settles a cohort by its checks alone, on the runs its schedule counts and no others.
 *
 * @param runs - The cohort's runs, in the order they started.
 * @param grading - The fixture, its registration and the context.
 * @returns The cohort's part of the scorecard.
 * @throws EvalsError when a run's checks haven't run and can't.
 */
export async function checkedCohort(
  runs: CohortRuns,
  grading: Pick<CohortGrading, 'fixture' | 'registration' | 'context'>,
): Promise<Cohort> {
  const { fixture, ...checking } = grading
  const { keep, counts } = fixture
  const { harness, model, effort } = runs[0].record
  const passes = await inSequence(runs, async (run) => ({
    run,
    pass: await checkOnce(fixture, run, checking),
  }))
  const byCondition = Map.groupBy(passes, ({ run }) => run.record.condition)
  const counted = [...byCondition.values()].flatMap(
    (group) => scheduled(group, ({ pass }) => pass.results).counted,
  )
  const conditions = summarise(
    counted.map(({ run, pass }) => ({ run, checks: pass.results })),
    [],
  )
  const found = counted.map(({ run, pass }) => ({
    condition: run.record.condition,
    counts: pass.counts,
  }))
  return {
    harness,
    model,
    effort,
    grader: CHECKS_ALONE,
    orders: 'one',
    stopped: null,
    conditions,
    verdicts: keepVerdicts(conditions, keep),
    tie: tieVerdict(conditions, keep),
    why: [],
    judgements: [],
    uncounted: runs.length - counted.length,
    ...(counts.length > 0 ? { counts: compareCounts(counts, found, keep.baseline) } : {}),
  }
}
