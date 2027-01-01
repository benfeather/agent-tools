import { createHash } from 'node:crypto'

import { EvalsError } from './evals-error.ts'
import type { Fixture } from './load-fixture.ts'
import { poolDigest } from './proof-registration.ts'
import type { StoredRun } from './read-runs.ts'
import { scheduleOf } from './run-schedule.ts'

/** The fields of a fixture that say what its agent is asked. */
type Situation = Partial<Pick<Fixture, 'thread' | 'maxCalls' | 'prompt' | 'commit'>>

/**
 * Finds what a decision case registers of its situation: all of it.
 *
 * @param fixture - The fixture.
 * @returns Its situation, or undefined when it is no decision case.
 */
function caseSituation(fixture: Fixture): Situation | undefined {
  const { thread, maxCalls, prompt, commit } = fixture
  const isCase = thread !== undefined || maxCalls !== undefined
  return isCase ? { thread, maxCalls, prompt, commit } : undefined
}

/**
 * Digests what a fixture fixes before its first run.
 *
 * @param fixture - The fixture.
 * @param situation - What of its situation is fixed with the rest.
 * @returns A SHA-256 hex digest.
 */
function digestOf(fixture: Fixture, situation: Situation): string {
  const { rubric, keep, checks, checkFiles, graderSeesRun, counts, headlessLine } = fixture
  const schedule = scheduleOf(keep)
  const fixed = {
    rubric,
    keep,
    checks,
    checkFiles,
    ...(graderSeesRun ? { graderSeesRun } : {}),
    ...(counts.length > 0 ? { counts } : {}),
    ...(headlessLine === undefined ? {} : { headlessLine }),
    ...situation,
    ...(schedule === undefined ? {} : { schedule }),
  }
  return createHash('sha256').update(JSON.stringify(fixed)).digest('hex')
}

/**
 * Fingerprints what a fixture fixes before its first run: prompt, rubric, keep rule, checks, the
 * files in its checks folder, whether its grader sees the runs, its behaviour counts and its
 * headless line, so none can be tuned to the results. The last three are in it only when on or
 * declared, so a fixture without them keeps the digest it had. A decision case's whole situation is
 * in it too (its thread, prompt, commit and cap), and so is the run schedule of a rule that says who
 * decides.
 *
 * @param fixture - The fixture.
 * @returns A SHA-256 hex digest.
 */
export function registrationOf(fixture: Fixture): string {
  return digestOf(fixture, caseSituation(fixture) ?? { prompt: fixture.prompt })
}

/**
 * Fingerprints a fixture as `registrationOf` did while only a decision case's prompt was in it, to
 * recognise the runs recorded then.
 *
 * @param fixture - The fixture.
 * @returns A SHA-256 hex digest; a decision case's is its registration.
 */
export function promptlessRegistrationOf(fixture: Fixture): string {
  return digestOf(fixture, caseSituation(fixture) ?? {})
}

/** A run as pre-registration sees it. */
export type RegisteredRun = Pick<StoredRun, 'dir' | 'record' | 'checks'>

/**
 * Finds the registration a run stands under: that of the checks last run on it, else its own.
 *
 * @param run - The run.
 * @returns The digest, or undefined for a run recorded before registration existed.
 */
export function standingRegistration(run: RegisteredRun): string | undefined {
  return run.checks.at(-1)?.registration ?? run.record.registration
}

/**
 * Refuses to grade runs made under a different prompt, rubric, keep rule, checks, check scripts or
 * behaviour counts or headless line than the fixture's now, or with its grader seeing the runs or not where it now
 * does the other, or recorded before the prompt was registered. A run amended to the fixture's checks and counts stands as made under them.
 *
 * @param fixture - The fixture as it stands.
 * @param runs - Its runs.
 * @throws EvalsError `not-registered` naming the first run whose registration differs.
 */
export function assertRegistered(fixture: Fixture, runs: readonly RegisteredRun[]): void {
  const current = registrationOf(fixture)
  const stale = runs.find((run) => standingRegistration(run) !== current)
  if (stale === undefined) return
  if (standingRegistration(stale) === promptlessRegistrationOf(fixture)) {
    throw new EvalsError(
      'not-registered',
      `${stale.dir} was recorded before a run's registration held its prompt, so it may have run another; ` +
        `\`recheck\` amends it if ${fixture.name}'s committed versions show one prompt. Otherwise start a new fixture`,
    )
  }
  throw new EvalsError(
    'not-registered',
    `${fixture.name}'s prompt, rubric, keep rule, checks, check scripts, counts, graderSeesRun or headlessLine, or a decision case's thread, commit or cap, changed after ${stale.dir} ran; ` +
      'restore them, or start a new fixture. If only checks or counts were added or fixed, `recheck` amends the runs',
  )
}

/**
 * Fingerprints which cases a proof has, as they are now.
 *
 * @param cases - The cases.
 * @returns Their `poolDigest`.
 */
export function poolOf(cases: readonly Fixture[]): string {
  return poolDigest(cases.map((each) => ({ name: each.name, registration: registrationOf(each) })))
}
