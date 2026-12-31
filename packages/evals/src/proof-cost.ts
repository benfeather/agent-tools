import { type CaseRuns, judgementsLeft } from './judgements-left.ts'
import type { PlacedCase, Proof } from './place-cases.ts'
import { proofForecast } from './proof-forecast.ts'
import type { Standing } from './proof-runs.ts'
import { SCHEDULE } from './run-schedule.ts'

/**
 * Says what a proof has and what it will cost to finish.
 *
 * @param proof - The proof.
 * @param cases - Where its cases stand.
 * @returns One line.
 */
export async function costLine(proof: Proof, cases: readonly PlacedCase[]): Promise<string> {
  const { grading, harness, runsDir } = proof
  const standings = cases.flatMap(({ baseline, condition }) => [
    baseline.standing,
    condition.standing,
  ])
  const recorded = {
    runs: standings.flatMap(({ runs }) => runs),
    interrupted: standings.flatMap(({ interrupted }) => interrupted),
  }
  const sum = (count: (standing: Standing) => number): number =>
    standings.reduce((total, standing) => total + count(standing), 0)
  const wanted = { runs: sum((each) => each.wanted.runs), most: sum((each) => each.wanted.most) }
  const counted = cases.map(({ fixture, baseline, condition }): CaseRuns => {
    const sides = [baseline, condition]
    return {
      fixture,
      runs: sides.flatMap(({ standing }) => standing.runs.slice(0, SCHEDULE.runs)),
    }
  })
  const judgements = await judgementsLeft(counted, { ...grading, harness: harness.name, runsDir })
  const forecast = proofForecast(wanted, recorded, judgements)
  return `${recorded.runs.length} runs recorded; to make: ${forecast}`
}
