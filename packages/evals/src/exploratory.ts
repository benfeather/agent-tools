import { join } from 'node:path'

import type { Fixture } from './load-fixture.ts'
import type { PooledCohort } from './pool.ts'
import {
  changedSince,
  poolDigest,
  type ProofKind,
  readProof,
  type RegisteredCase,
  type RegisteredProof,
} from './proof-registration.ts'
import { readRunsSoFar, type StoredRun } from './read-runs.ts'
import { registrationOf, standingRegistration } from './registration.ts'

/**
 * Says what some runs share, or everything they have when they differ.
 *
 * @param values - Each run's value.
 * @param whenNone - What to say when there are no runs.
 * @returns The text.
 */
function shared(values: readonly string[], whenNone: string): string {
  return values.length === 0 ? whenNone : [...new Set(values)].join(' ')
}

/**
 * Tells whether a run is one side's of a proof.
 *
 * @param kind - Which proof.
 * @param run - The run.
 * @returns True when it is.
 */
function isOf(kind: ProofKind, run: StoredRun): boolean {
  const { harness, model, effort, condition } = run.record
  return (
    harness === kind.harness &&
    model === kind.model &&
    effort === kind.effort &&
    [kind.condition, kind.baseline].includes(condition)
  )
}

/**
 * Describes a registered case by the runs it has, so that a changed condition, harness version or
 * task shows wherever the runs came from, and so do checks amended or edited since.
 *
 * @param runs - The case's runs in the proof.
 * @param fixture - The case as it stands.
 * @param kind - Which proof.
 * @param was - The case as registered, which stands where there are no runs.
 * @returns The case.
 */
function asRun(
  runs: readonly StoredRun[],
  fixture: Fixture,
  kind: ProofKind,
  was: RegisteredCase,
): RegisteredCase {
  const madeAs = (condition: string): string[] =>
    runs
      .filter(({ record }) => record.condition === condition)
      .map(({ record }) => (record.sealed === true ? (record.fingerprint ?? 'none') : 'unsealed'))
  return {
    name: was.name,
    registration: shared(
      [
        registrationOf(fixture),
        ...runs.flatMap((run) => [
          run.record.registration ?? 'none',
          standingRegistration(run) ?? 'none',
        ]),
      ],
      was.registration,
    ),
    condition: shared(madeAs(kind.condition), was.condition),
    baseline: shared(madeAs(kind.baseline), was.baseline),
  }
}

/**
 * Says how a pool's runs differ from the proof they were registered as.
 *
 * @param fixtures - The pool's fixtures.
 * @param runsDir - The folder of runs.
 * @param proof - The registration.
 * @returns The difference, or null when there is none.
 */
async function strayFrom(
  fixtures: readonly Fixture[],
  runsDir: string,
  proof: RegisteredProof,
): Promise<string | null> {
  const unknown = { registration: '', condition: '', baseline: '' }
  const found = await Promise.all(
    fixtures.map(async (fixture) => {
      const { name } = fixture
      const was = proof.cases.find((each) => each.name === name) ?? { name, ...unknown }
      const { runs } = await readRunsSoFar(join(runsDir, name))
      const own = runs.filter((run) => isOf(proof, run))
      return { own, asMade: asRun(own, fixture, proof, was) }
    }),
  )
  const change = changedSince(
    proof,
    found.map(({ asMade }) => asMade),
  )
  if (change !== null) return change
  const pool = poolDigest(proof.cases)
  const stray = found.flatMap(({ own }) => own).find(({ record }) => record.pool !== pool)
  return stray === undefined ? null : `holding ${stray.dir}, which was made for other cases`
}

/**
 * Withholds the verdict of a pooled cohort whose cases and schedules weren't registered before its
 * first run, since they could have been picked by their results. A pool whose keep rules don't say
 * who decides states no schedule, and stands as it is.
 *
 * @param cohort - The cohort.
 * @param fixtures - The pool's fixtures.
 * @param runsDir - The folder of runs.
 * @returns The cohort, marked exploratory and without a verdict where that is so.
 */
export async function heldToRegistration(
  cohort: PooledCohort,
  fixtures: readonly Fixture[],
  runsDir: string,
): Promise<PooledCohort> {
  if (fixtures.every(({ keep }) => keep.by === undefined)) return cohort
  const { harness, model, effort, verdict } = cohort
  const { condition, baseline } = verdict
  const proof = await readProof(runsDir, { condition, baseline, harness, model, effort })
  const change = proof === undefined ? null : await strayFrom(fixtures, runsDir, proof)
  if (proof !== undefined && change === null) return cohort
  const exploratory =
    proof === undefined
      ? 'these cases and their schedule weren’t registered before the first run, as prove does'
      : `registered at ${proof.registeredAt}, and now ${change}`
  const none = { margin: null, p: null, keep: null, withheld: `exploratory: ${exploratory}` }
  return {
    ...cohort,
    exploratory,
    fixtures: cohort.fixtures.map((each) => ({ ...each, verdict: { ...each.verdict, ...none } })),
    verdict: { condition, baseline, ...none },
    carriedBy: [],
  }
}
