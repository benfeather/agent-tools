import { type CaseLeft, type CaseRuns, type Judging, leftOf } from './case-left.ts'
import { gradingCosts, type GradingLeft } from './grading-costs.ts'
import { decidedByChecks } from './keep-rule.ts'

/**
 * Counts what a proof still needs from its graders, and finds what that cost so far.
 *
 * @param cases - The proof's cases.
 * @param judging - Who judges.
 * @returns What is left; nothing when its checks decide every case.
 */
export async function gradingLeft(
  cases: readonly CaseRuns[],
  judging: Judging,
): Promise<GradingLeft> {
  const graded = cases.filter(({ fixture }) => !decidedByChecks(fixture.keep))
  const [left, costs] = await Promise.all([
    Promise.all(graded.map((each) => leftOf(each, judging))),
    gradingCosts(
      judging.runsDir,
      graded.map(({ fixture }) => fixture.name),
    ),
  ])
  const most = (kind: keyof CaseLeft): number => left.reduce((sum, each) => sum + each[kind], 0)
  return {
    judgements: { most: most('judgements'), costs: costs.judgements },
    summaries: { most: most('summaries'), costs: costs.summaries },
  }
}
