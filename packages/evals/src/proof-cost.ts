import type { CaseRuns } from './case-left.ts'
import { gradingLeft } from './grading-left.ts'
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
  const { grading, harness, runsDir, name, baseline } = proof
  const standings = cases.flatMap((each) => [each.baseline.standing, each.condition.standing])
  const recorded = {
    runs: standings.flatMap(({ runs }) => runs),
    interrupted: standings.flatMap(({ interrupted }) => interrupted),
  }
  const sum = (count: (standing: Standing) => number): number =>
    standings.reduce((total, standing) => total + count(standing), 0)
  const wanted = { runs: sum((each) => each.wanted.runs), most: sum((each) => each.wanted.most) }
  const counted = cases.map((each): CaseRuns => {
    const sides = [each.baseline, each.condition]
    return {
      fixture: each.fixture,
      runs: sides.flatMap(({ standing }) => standing.runs.slice(0, SCHEDULE.runs)),
    }
  })
  const pair = [name, baseline] as const
  const judging = { ...grading, harness: harness.name, runsDir, pair }
  const left = await gradingLeft(counted, judging)
  const forecast = proofForecast(wanted, recorded, left)
  return `${recorded.runs.length} runs recorded; to make: ${forecast}`
}
