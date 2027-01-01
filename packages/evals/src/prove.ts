import { join } from 'node:path'

import { borrowRuns } from './baseline-store.ts'
import { cliVersion } from './cli-version.ts'
import { inSequence } from './in-sequence.ts'
import { onSide, type PlacedCase, placedCases, type Proof } from './place-cases.ts'
import { costLine } from './proof-cost.ts'
import { type RegisteredProof, registerProof } from './proof-registration.ts'
import { type CaseSide, type Standing, standingOf } from './proof-runs.ts'
import { registrationOf } from './registration.ts'
import { runOnce, type RunReach } from './run-once.ts'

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
 * Describes a proof as it is registered.
 *
 * @param proof - The proof.
 * @param cases - Its cases.
 * @param now - When it is registered.
 * @returns The registration.
 */
function registrationFor(proof: Proof, cases: readonly PlacedCase[], now: Date): RegisteredProof {
  const { name, baseline, harness, tier, effort } = proof
  return {
    condition: name,
    baseline,
    harness: harness.name,
    model: harness.models[tier],
    effort,
    registeredAt: now.toISOString(),
    cases: cases.map((each) => ({
      name: each.fixture.name,
      registration: registrationOf(each.fixture),
      condition: each.condition.fingerprint,
      baseline: each.baseline.fingerprint,
    })),
  }
}

/**
 * Makes the runs a proof still wants, one after another, having first refused whatever would make
 * them useless, registered its cases and their schedule, and said what they will cost. Recorded runs
 * count, so a proof that was cut short goes on where it stopped, and one that is whole makes none.
 *
 * @param proof - The proof.
 * @param reach - What making a run reaches, and who is told of the forecast and of each run.
 * @throws EvalsError as `placedCases` does, before the proof is registered, as
 *   `standingOf` and `registerProof` do, before any run is made, and as `runOnce`
 *   does.
 */
export async function makeProofRuns(proof: Proof, reach: RunReach): Promise<void> {
  const { context, notify } = reach
  const { runsDir } = proof
  const making = { proof, reach, cli: await cliVersion(proof.harness, context.exec) }
  const cases = await placedCases(making)
  await registerProof(runsDir, registrationFor(proof, cases, context.now()), {
    condition: cases.flatMap(({ condition }) => condition.own),
    baseline: cases.flatMap(({ baseline }) => baseline.own),
  })
  notify(await costLine(proof, cases))
  await inSequence(
    cases.flatMap(({ sides }) => sides),
    (side) =>
      onSide(side, making, async (own, made) => {
        const { runs } = await complete(made, reach)
        if (side.store === undefined) return
        await borrowRuns(runs, join(runsDir, side.fixture.name))
        // The proof's own folder is what grading reads.
        await standingOf(own, context)
      }),
  )
}
