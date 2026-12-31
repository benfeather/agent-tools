import { join } from 'node:path'

import { baselineDir, borrowRuns } from './baseline-store.ts'
import { type ConditionChoice, withCondition } from './build-condition.ts'
import { inSequence } from './in-sequence.ts'
import type { Fixture } from './load-fixture.ts'
import { proofForecast } from './proof-forecast.ts'
import { type CaseSide, type Standing, standingOf } from './proof-runs.ts'
import { runOnce, type RunReach } from './run-once.ts'

/** A proof to make: one condition against the baseline over many cases. */
export interface Proof extends Pick<CaseSide, 'harness' | 'tier' | 'effort' | 'runsDir'> {
  readonly cases: readonly Fixture[]
  readonly choice: ConditionChoice
  /** The built condition the cases' keep rule names as its baseline. */
  readonly baseline: string
  /** Where baseline runs are kept for every cohort to share, or undefined to keep them with the rest. */
  readonly baselines: string | undefined
}

/** One condition of one case, before its condition is built. */
interface Side {
  readonly fixture: Fixture
  readonly choice: ConditionChoice
  /** Whether its runs go to the store of shared baselines. */
  readonly shared: boolean
}

/**
 * Lists a proof's sides: each case's baseline, then its condition.
 *
 * @param proof - The proof.
 * @returns The sides.
 */
function sidesOf(proof: Proof): Side[] {
  const { cases, choice, baseline, baselines } = proof
  return cases.flatMap((fixture) => [
    {
      fixture,
      choice: { condition: baseline, plant: [] },
      shared: baselines !== undefined,
    },
    { fixture, choice, shared: false },
  ])
}

/**
 * Makes the runs a side still wants, looking again after each round, since a second run may differ
 * from the first and want a third.
 *
 * @param side - The side.
 * @param reach - What making a run reaches.
 * @returns Where the side stands, wanting nothing.
 * @throws EvalsError as `runOnce` and `standingOf` do.
 */
async function complete(side: CaseSide, reach: RunReach): Promise<Standing> {
  const standing = await standingOf(side, reach.context)
  if (standing.wanted.runs === 0) return standing
  await inSequence(Array.from({ length: standing.wanted.runs }), () => runOnce(side, reach))
  return complete(side, reach)
}

/**
 * Makes the runs a proof still wants, one after another, having first said what they will cost and
 * refused whatever would make them useless. Recorded runs count, so a proof that was cut short
 * goes on where it stopped, and one that is whole makes none.
 *
 * @param proof - The proof.
 * @param reach - What making a run reaches, and who is told of the forecast and of each run.
 * @throws EvalsError as `standingOf` does, before any run is made, and as `runOnce` does.
 */
export async function makeProofRuns(proof: Proof, reach: RunReach): Promise<void> {
  const { harness, tier, effort, runsDir, baselines } = proof
  const { context, notify } = reach
  const onSide = <T>(side: Side, use: (built: CaseSide) => Promise<T>): Promise<T> =>
    withCondition(side.choice, side.fixture, async (condition) => {
      const built = { fixture: side.fixture, condition, harness, tier, effort, runsDir }
      if (!side.shared || baselines === undefined) return use(built)
      return use({ ...built, runsDir: await baselineDir(baselines, built, context.exec) })
    })
  const sides = sidesOf(proof)
  const standings = await inSequence(sides, (side) =>
    onSide(side, (built) => standingOf(built, context)),
  )
  const sum = (count: (standing: Standing) => number): number =>
    standings.reduce((total, standing) => total + count(standing), 0)
  const recorded = {
    runs: standings.flatMap(({ runs }) => runs),
    interrupted: standings.flatMap(({ interrupted }) => interrupted),
  }
  const wanted = { runs: sum((each) => each.wanted.runs), most: sum((each) => each.wanted.most) }
  notify(`${recorded.runs.length} runs recorded; to make: ${proofForecast(wanted, recorded)}`)
  await inSequence(sides, (side) =>
    onSide(side, async (built) => {
      const { runs } = await complete(built, reach)
      if (side.shared) await borrowRuns(runs, join(runsDir, side.fixture.name))
    }),
  )
}
