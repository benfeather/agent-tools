import { baselineDir } from './baseline-store.ts'
import { type ConditionChoice, withCondition } from './build-condition.ts'
import { digestStaged, fingerprintOf } from './fingerprint.ts'
import type { Judging } from './case-left.ts'
import { inSequence } from './in-sequence.ts'
import type { Fixture } from './load-fixture.ts'
import { type CaseSide, type Standing, standingOf } from './proof-runs.ts'
import { poolOf } from './registration.ts'
import type { RunReach } from './run-once.ts'
import { assertAble } from './start-agent.ts'

/** A proof to make: one condition against the baseline over many cases. */
export interface Proof extends Pick<CaseSide, 'harness' | 'tier' | 'effort' | 'runsDir'> {
  readonly cases: readonly Fixture[]
  readonly choice: ConditionChoice
  /** The name its runs are recorded under. */
  readonly name: string
  /** The built condition the cases' keep rule names as its baseline. */
  readonly baseline: string
  /** Where baseline runs are kept for every cohort to share, or undefined to keep them with the rest. */
  readonly baselines: string | undefined
  /** Who judges the cases a grader decides. */
  readonly grading: Pick<Judging, 'graderFor' | 'orders'>
}

/** One condition of one case, before its condition is built. */
export interface Side {
  readonly fixture: Fixture
  readonly choice: ConditionChoice
  /** The folder of the store its runs are shared in, or undefined for the proof's own. */
  readonly store: string | undefined
}

/** Where a side stands before the proof starts. */
export interface Placed {
  readonly fingerprint: string
  /** By the runs it will count: the shared ones, for a shared side. */
  readonly standing: Standing
  /** The runs already in the proof's own folder. */
  readonly own: readonly string[]
}

/** What finding and making a side's runs reaches, besides the side. */
export interface Making {
  readonly proof: Proof
  /** The harness CLI's version. */
  readonly cli: string
  readonly reach: RunReach
}

/**
 * Builds a side's condition and says what its runs are made of.
 *
 * @param side - The side.
 * @param making - The proof and what it reaches.
 * @param use - Uses the side in the proof's own folder, and the same where its runs are made.
 * @returns What it gives.
 */
export function onSide<T>(
  side: Side,
  making: Making,
  use: (own: CaseSide, made: CaseSide) => Promise<T>,
): Promise<T> {
  const { proof, cli } = making
  const { harness, tier, effort, runsDir, cases } = proof
  const { fixture, choice, store } = side
  return withCondition(choice, fixture, async (condition) => {
    const pool = poolOf(cases)
    const request = { fixture, condition, harness, tier, effort, runsDir, pool, mustSeal: true }
    const { skillsDir, skills } = condition
    const staged = await digestStaged({ skillsDir, skills, bin: fixture.bin })
    const own = { ...request, fingerprint: fingerprintOf(request, { staged, cli }) }
    const dir = store === undefined ? runsDir : baselineDir(store, own)
    return use(own, { ...own, runsDir: dir })
  })
}

/**
 * Finds where a side stands, having looked at every run it has in either folder.
 *
 * @param side - The side.
 * @param making - The proof and what it reaches.
 * @returns Where it stands.
 * @throws EvalsError as `standingOf` does.
 */
function placed(side: Side, making: Making): Promise<Placed> {
  const { context } = making.reach
  return onSide(side, making, async (own, made) => {
    const local = await standingOf(own, context)
    const standing = side.store === undefined ? local : await standingOf(made, context)
    const { fingerprint } = own
    return { fingerprint, standing, own: local.runs.map(({ dir }) => dir) }
  })
}

/** A case with both its sides, and where each stands. */
export interface PlacedCase {
  readonly fixture: Fixture
  readonly sides: readonly [baseline: Side, condition: Side]
  readonly baseline: Placed
  readonly condition: Placed
}

/**
 * Finds where a case's two sides stand.
 *
 * @param fixture - The case.
 * @param making - The proof and what it reaches.
 * @returns The case.
 */
async function placedCase(fixture: Fixture, making: Making): Promise<PlacedCase> {
  const { choice, baseline, baselines } = making.proof
  const sides = [
    { fixture, choice: { condition: baseline, plant: [] }, store: baselines },
    { fixture, choice, store: undefined },
  ] as const
  return {
    fixture,
    sides,
    baseline: await placed(sides[0], making),
    condition: await placed(sides[1], making),
  }
}

/**
 * Finds where every case of a proof stands, having first refused a proof whose harness can't take
 * one of them, since the cases before it would have been paid for.
 *
 * @param making - The proof and what it reaches.
 * @returns The cases.
 * @throws EvalsError as `assertAble` and `standingOf` do.
 */
export function placedCases(making: Making): Promise<PlacedCase[]> {
  const { cases, harness } = making.proof
  for (const { maxCalls, thread } of cases) assertAble({ harness, maxTurns: maxCalls, thread })
  return inSequence(cases, (fixture) => placedCase(fixture, making))
}
