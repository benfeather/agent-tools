import { mkdir } from 'node:fs/promises'
import { join } from 'node:path'

import type { Activation } from '../src/activation-log.ts'
import { recordFirstChecks } from '../src/check-record.ts'
import type { Fixture } from '../src/load-fixture.ts'
import { promptlessRegistrationOf, registrationOf } from '../src/registration.ts'
import { type RunRecord, writeRun } from '../src/run-record.ts'
import type { CheckResult } from '../src/run-checks.ts'
import { EMPTY_TRANSCRIPT, type Tokens } from '../src/transcript.ts'

/** A run to record: its condition and change, the rest defaulted. */
export interface FakeRun {
  readonly condition: string
  readonly diff: string
  readonly harness?: string
  readonly skills?: readonly string[]
  readonly words?: number
  readonly turns?: number | null
  /** The tokens it used; the same for every run by default. */
  readonly tokens?: Tokens | null
  /** Whether its transcript reached the end; it did by default. */
  readonly completed?: boolean
  /** What its agent cost in dollars; not reported by default. */
  readonly costUsd?: number
  /** How its agent exited; 0 by default. */
  readonly exitCode?: number
  /** Its user-level instructions; none by default. */
  readonly instructions?: string
  /** Its activation log; by default it opened each of its skills. */
  readonly activation?: readonly Activation[]
  /** The turns it was given, for a trigger run; a full run by default. */
  readonly maxTurns?: number
  /** Whether its fixture capped its model calls; not by default. */
  readonly capped?: boolean
  /** How long its agent ran; a millisecond by default. */
  readonly durationMs?: number
  /** What decided what it could do; the same for every run by default. */
  readonly fingerprint?: string
  /** Whether it was recorded before its fixture's prompt was registered; not by default. */
  readonly promptless?: boolean
  /** What its harness printed; nothing by default. */
  readonly transcript?: string
  /** What its fixture's checks found on it; by default they have yet to run. */
  readonly results?: readonly CheckResult[]
}

const TOKENS: Tokens = { input: 10, output: 5, cacheRead: 100, cacheWrite: 0 }

/**
 * Makes a run's record as `evals run` would, under the fixture's registration.
 *
 * @param fixture - The fixture it ran.
 * @param run - What it did.
 * @param startedAt - When it started.
 * @returns The record.
 */
function recordOf(fixture: Fixture, run: FakeRun, startedAt: string): RunRecord {
  const { condition, harness = 'fake', skills = [], words = 0, turns = 3, tokens = TOKENS } = run
  return {
    ...EMPTY_TRANSCRIPT,
    fixture: fixture.name,
    commit: fixture.commit,
    condition,
    revisions: {},
    instructions: run.instructions ?? '',
    skills,
    words,
    strippedSkillDirs: [],
    sealed: true,
    sealRefusal: null,
    harness,
    tier: 'standard',
    model: `${harness}-standard`,
    effort: 'medium',
    startedAt,
    durationMs: run.durationMs ?? 1,
    machine: { name: 'test-machine', cores: 4, load: { start: [0, 0, 0], end: [0, 0, 0] } },
    exitCode: run.exitCode ?? 0,
    completed: run.completed ?? true,
    turns,
    costUsd: run.costUsd ?? null,
    tokens,
    registration:
      run.promptless === true ? promptlessRegistrationOf(fixture) : registrationOf(fixture),
    cli: 'fake 1.0',
    fingerprint: run.fingerprint ?? 'fake',
    ...(run.maxTurns === undefined ? {} : { trigger: { maxTurns: run.maxTurns, stopped: true } }),
    ...(run.capped === true ? { cap: { maxCalls: 10, stopped: true } } : {}),
  }
}

/**
 * Writes run folders as `evals run` would, under the fixture's registration, without running
 * an agent. Each starts a second after the one before.
 *
 * @param runsDir - Where run folders go, one subfolder per fixture.
 * @param fixture - The fixture they ran.
 * @param runs - What each run did.
 * @param firstSecond - When the first starts, for runs that join others in the folder.
 */
export async function writeFakeRuns(
  runsDir: string,
  fixture: Fixture,
  runs: readonly FakeRun[],
  firstSecond = 0,
): Promise<void> {
  await mkdir(join(runsDir, fixture.name), { recursive: true })
  await Promise.all(
    runs.map(async (run, index) => {
      const { diff, skills = [] } = run
      const startedAt = new Date(Date.UTC(2026, 11, 7, 0, 0, firstSecond + index)).toISOString()
      const record = recordOf(fixture, run, startedAt)
      const opened = skills.map((skill) => ({ skill, file: 'SKILL.md', tool: 'sh' }))
      const dir = await writeRun(runsDir, {
        record,
        activation: run.activation ?? opened,
        transcript: run.transcript ?? '',
        stderr: '',
        diff,
      })
      if (run.results === undefined) return
      const { registration } = record
      const { results } = run
      await recordFirstChecks(dir, { at: startedAt, registration, amendment: null, results })
    }),
  )
}
