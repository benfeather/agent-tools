import { fingerprintOf } from './fingerprint.ts'
import type { Effort, Harness, Tier } from './harness.ts'
import type { Condition } from './load-condition.ts'
import type { Fixture } from './load-fixture.ts'
import { registrationOf } from './registration.ts'
import type { AgentOutcome } from './run-agent.ts'
import type { RunMachine, RunRecord } from './run-record.ts'

/** One replicate: a fixture under a condition, in a harness, on a tier and effort. */
export interface RunRequest {
  readonly fixture: Fixture
  readonly condition: Condition
  readonly harness: Harness
  readonly tier: Tier
  readonly effort: Effort
  /** Where run folders go, one subfolder per fixture. */
  readonly runsDir: string
  /** Makes it a trigger run, stopped after this many turns in place of the fixture's cap; undefined for a full run. */
  readonly maxTurns?: number | undefined
  /** The digest of the registered cases a proof's run is made for; undefined for any other run. */
  readonly pool?: string
  /** Whether to refuse the run rather than make it unsealed; it is made by default. */
  readonly mustSeal?: boolean
}

/** What a run found out before and during its agent's session. */
export interface Session {
  /** ISO 8601. */
  readonly startedAt: string
  readonly machine: RunMachine
  readonly strippedSkillDirs: readonly string[]
  readonly outcome: AgentOutcome
  /** The version of the harness's CLI. */
  readonly cli: string
}

/**
 * Says what held a run to a number of model calls: a trigger run's limit, or else its fixture's cap.
 *
 * @param request - What was run.
 * @param outcome - Whether the limit ended it, and the calls made past it.
 * @returns The record's field for it, if it was held.
 */
function limitOf(
  request: Pick<RunRequest, 'maxTurns' | 'fixture'>,
  outcome: Pick<AgentOutcome, 'stoppedAtLimit' | 'overshot'>,
): Pick<RunRecord, 'trigger' | 'cap'> {
  const { maxTurns, fixture } = request
  const { stoppedAtLimit: stopped, overshot } = outcome
  if (maxTurns !== undefined) return { trigger: { maxTurns, stopped } }
  if (fixture.maxCalls === undefined) return {}
  const cap = { maxCalls: fixture.maxCalls, stopped }
  return { cap: overshot === 0 ? cap : { ...cap, overshot } }
}

/**
 * Builds a run's record.
 *
 * @param request - What was run.
 * @param session - What its session showed.
 * @returns The record.
 */
export function recordOf(request: RunRequest, session: Session): RunRecord {
  const { fixture, condition, harness, tier, effort } = request
  const { name, skills, words, revisions, instructions } = condition
  const { startedAt, machine, strippedSkillDirs, outcome, cli } = session
  const { sealRefusal, interrupted } = outcome
  return {
    fixture: fixture.name,
    commit: fixture.commit,
    condition: name,
    skills,
    words,
    revisions,
    instructions,
    harness: harness.name,
    tier,
    model: harness.models[tier],
    effort,
    startedAt,
    durationMs: outcome.durationMs,
    machine,
    exitCode: outcome.result.exitCode,
    strippedSkillDirs,
    ...outcome.transcript,
    // Whatever the CLI had reported by then leaves out the call that was cut off.
    ...(interrupted ? { costUsd: null } : {}),
    sealed: sealRefusal === null,
    sealRefusal,
    registration: registrationOf(fixture),
    cli,
    fingerprint: fingerprintOf(request, { staged: outcome.staged, cli }),
    ...(request.pool === undefined ? {} : { pool: request.pool }),
    ...limitOf(request, outcome),
    ...(interrupted ? { interrupted } : {}),
  }
}
