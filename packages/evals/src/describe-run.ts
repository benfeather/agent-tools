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
}

/** What a run found out before and during its agent's session. */
export interface Session {
  /** ISO 8601. */
  readonly startedAt: string
  readonly machine: RunMachine
  readonly strippedSkillDirs: readonly string[]
  readonly outcome: AgentOutcome
}

/**
 * Says what held a run to a number of model calls: a trigger run's limit, or else its fixture's cap.
 *
 * @param maxTurns - The trigger run's limit, or undefined for a full run.
 * @param maxCalls - The fixture's cap, or undefined for none.
 * @param stopped - Whether it ended the run.
 * @returns The record's field for it, if it was held.
 */
function limitOf(
  maxTurns: number | undefined,
  maxCalls: number | undefined,
  stopped: boolean,
): Pick<RunRecord, 'trigger' | 'cap'> {
  if (maxTurns !== undefined) return { trigger: { maxTurns, stopped } }
  return maxCalls === undefined ? {} : { cap: { maxCalls, stopped } }
}

/**
 * Builds a run's record.
 *
 * @param request - What was run.
 * @param session - What its session showed.
 * @returns The record.
 */
export function recordOf(request: RunRequest, session: Session): RunRecord {
  const { fixture, condition, harness, tier, effort, maxTurns } = request
  const { name, skills, words, revisions, instructions } = condition
  const { startedAt, machine, strippedSkillDirs, outcome } = session
  const { sealRefusal, stoppedAtLimit: stopped, interrupted } = outcome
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
    sealed: sealRefusal === null,
    sealRefusal,
    registration: registrationOf(fixture),
    ...limitOf(maxTurns, fixture.maxCalls, stopped),
    ...(interrupted ? { interrupted } : {}),
  }
}
