import type { Amendment } from './check-record.ts'
import { EvalsError } from './evals-error.ts'
import type { Exec } from './exec.ts'
import { committedVersions, type History } from './fixture-history.ts'
import type { Fixture } from './load-fixture.ts'
import type { StoredRun } from './read-runs.ts'
import { promptlessRegistrationOf, type RegisteredRun, registrationOf } from './registration.ts'

/**
 * Lists the names whose values differ between two records.
 *
 * @param was - The earlier record.
 * @param now - The later one.
 * @returns The names changed, dropped or added.
 */
function changedKeys(
  was: Readonly<Record<string, string>>,
  now: Readonly<Record<string, string>>,
): string[] {
  return [...new Set([...Object.keys(was), ...Object.keys(now)])].filter(
    (key) => was[key] !== now[key],
  )
}

/**
 * Lists a fixture's checks or counts by name.
 *
 * @param named - The checks or counts.
 * @returns What each runs, asks or looks for, by its name.
 */
function definitionsOf(named: readonly { readonly name: string }[]): Record<string, string> {
  return Object.fromEntries(named.map(({ name, ...rest }) => [name, JSON.stringify(rest)]))
}

/** The fixture version a run was made under. */
interface MadeUnder {
  readonly was: Fixture
  /** Whether the run's registration predates the prompt's place in it, so git alone tells it. */
  readonly promptUnrecorded: boolean
}

/**
 * Finds the version a run was made under, by its registration.
 *
 * @param fixture - The fixture as it stands.
 * @param run - The run.
 * @param history - The fixture's earlier versions.
 * @returns The version.
 * @throws EvalsError `not-registered` when no version is the run's, or its registration holds no
 *   prompt and the versions it fits have several.
 */
function madeUnder(fixture: Fixture, run: RegisteredRun, history: History): MadeUnder {
  const { versions, unreadable } = history
  const { registration } = run.record
  const exact = versions.find((version) => registrationOf(version) === registration)
  if (exact !== undefined) return { was: exact, promptUnrecorded: false }
  const fitting = versions.filter((version) => promptlessRegistrationOf(version) === registration)
  const [was] = fitting
  if (was === undefined) {
    throw new EvalsError(
      'not-registered',
      `no committed version of ${fixture.name} is the one ${run.dir} was made under, so what changed can't be told${unreadable.map((why) => `; ${why}`).join('')}`,
    )
  }
  if (fitting.some(({ prompt }) => prompt !== was.prompt)) {
    throw new EvalsError(
      'not-registered',
      `${run.dir} was recorded before a run's registration held its prompt, and ${fixture.name}'s prompt has changed in git, so which one it ran can't be told; start a new fixture`,
    )
  }
  return { was, promptUnrecorded: true }
}

/**
 * Finds how a fixture's checks and counts differ from those a run was registered under, by looking for the
 * version that has the run's own registration. Everything else registered must be as it was.
 *
 * @param fixture - The fixture as it stands.
 * @param run - The run.
 * @param history - The fixture's earlier versions.
 * @returns The amendment, or null when the run was registered under the fixture as it stands.
 * @throws EvalsError `not-registered` as `madeUnder` does, or when more than checks and counts changed.
 */
function amendmentOf(fixture: Fixture, run: RegisteredRun, history: History): Amendment | null {
  const from = run.record.registration
  if (from === registrationOf(fixture)) return null
  const { was, promptUnrecorded } = madeUnder(fixture, run, history)
  const { checks, checkFiles, counts } = fixture
  if (registrationOf({ ...was, checks, checkFiles, counts }) !== registrationOf(fixture)) {
    throw new EvalsError(
      'not-registered',
      `${fixture.name}'s prompt, rubric, keep rule, graderSeesRun, headlessLine or situation changed after ${run.dir} ran, not its checks and counts alone; restore them, or start a new fixture`,
    )
  }
  const recounted = changedKeys(definitionsOf(was.counts), definitionsOf(counts))
  return {
    from: promptUnrecorded ? promptlessRegistrationOf(was) : registrationOf(was),
    checks: changedKeys(definitionsOf(was.checks), definitionsOf(checks)),
    files: changedKeys(was.checkFiles, checkFiles),
    ...(recounted.length > 0 ? { counts: recounted } : {}),
    ...(promptUnrecorded ? { promptUnrecorded } : {}),
  }
}

/**
 * Finds how the fixture's checks and counts differ from those each run was registered under.
 *
 * @param fixture - The fixture as it stands.
 * @param runs - The runs.
 * @param exec - Runs git.
 * @returns Each run with its amendment, null for one registered under the fixture as it stands.
 * @throws EvalsError `not-registered` when more than checks and counts changed for one of them, or no
 *   committed version tells.
 */
export async function amendmentsFor(
  fixture: Fixture,
  runs: readonly StoredRun[],
  exec: Exec,
): Promise<{ readonly run: StoredRun; readonly amendment: Amendment | null }[]> {
  const registration = registrationOf(fixture)
  const amended = runs.some(({ record }) => record.registration !== registration)
  const history = amended
    ? await committedVersions(fixture, exec)
    : { versions: [], unreadable: [] }
  return runs.map((run) => ({ run, amendment: amendmentOf(fixture, run, history) }))
}
