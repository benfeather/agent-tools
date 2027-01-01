import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'

import { z } from 'zod'

import { type CheckRecord, readCheckRecord } from './check-record.ts'
import { EvalsError } from './evals-error.ts'
import { RUN_FILES } from './run-record.ts'

/** What grading reads from a run folder. */
export interface StoredRun {
  /** The run folder's name, unique within its fixture. */
  readonly id: string
  readonly dir: string
  readonly record: StoredRecord
  /**
   * Whether the agent opened one of its condition's skills, or null when its log shows only
   * paths that couldn't be resolved to one.
   */
  readonly activated: boolean | null
  /** The skill files it opened, as `activation.json` lists them. */
  readonly activation: z.infer<typeof ACTIVATION_SCHEMA>
  readonly diff: string
  /** What the fixture's checks and counts found on it; empty until they have run. */
  readonly checks: CheckRecord
}

/** The fields of `run.json` grading uses; a run recorded before an optional one existed lacks it. */
export type StoredRecord = z.infer<typeof RECORD_SCHEMA>

const RECORD_SCHEMA = z.object({
  condition: z.string(),
  skills: z.array(z.string()),
  words: z.number().optional(),
  instructions: z.string().optional(),
  harness: z.string(),
  tier: z.string().optional(),
  model: z.string(),
  effort: z.string(),
  startedAt: z.string(),
  exitCode: z.number(),
  turns: z.number().nullable(),
  costUsd: z.number().nullable().optional(),
  tokens: z
    .object({
      input: z.number(),
      output: z.number(),
      cacheRead: z.number(),
      cacheWrite: z.number(),
    })
    .nullable(),
  registration: z.string().optional(),
  fingerprint: z.string().optional(),
  pool: z.string().optional(),
  sealed: z.boolean().optional(),
  trigger: z.object({ maxTurns: z.number() }).optional(),
  cap: z.object({ maxCalls: z.number(), stopped: z.boolean() }).optional(),
  completed: z.boolean().optional(),
  interrupted: z.boolean().optional(),
  withheld: z.array(z.string()).optional(),
  durationMs: z.number().optional(),
  revisions: z.record(z.string(), z.string()).optional(),
})

/**
 * Makes unknown what an older runner recorded from an incomplete transcript. Its tokens were all 0,
 * unless counted from the agent's log. Its turns were 0, or, with no turn limit to have counted
 * them from that log, however many it had got to.
 *
 * @param record - The record as stored.
 * @returns The record.
 */
function withUnknownCounts(record: z.infer<typeof RECORD_SCHEMA>): StoredRecord {
  const { turns, tokens, completed, trigger, cap } = record
  const unlimited = trigger === undefined && cap === undefined
  const noTurns = (turns === 0 && completed !== true) || (completed === false && unlimited)
  const noTokens = completed !== true && Object.values(tokens ?? {}).every((count) => count === 0)
  return { ...record, turns: noTurns ? null : turns, tokens: noTokens ? null : tokens }
}

const ACTIVATION_SCHEMA = z.array(z.object({ skill: z.string().nullable(), tool: z.string() }))

/**
 * Tells whether a run activated its condition's skills.
 *
 * @param log - The run's activation log.
 * @param skills - The condition's skills.
 * @returns Whether it opened one, or null when only an unresolved path says it may have.
 */
function wasActivated(
  log: z.infer<typeof ACTIVATION_SCHEMA>,
  skills: readonly string[],
): boolean | null {
  if (log.some(({ skill }) => skill !== null && skills.includes(skill))) return true
  return log.some(({ skill }) => skill === null) ? null : false
}

/**
 * Reads one run folder.
 *
 * @param dir - The run folder.
 * @param id - Its name.
 * @returns The run.
 * @throws EvalsError `bad-run` when a file is missing or malformed.
 */
async function readRun(dir: string, id: string): Promise<StoredRun> {
  try {
    const [recordText, activationText, diff, checks] = await Promise.all([
      readFile(join(dir, RUN_FILES.record), 'utf8'),
      readFile(join(dir, RUN_FILES.activation), 'utf8'),
      readFile(join(dir, RUN_FILES.diff), 'utf8'),
      readCheckRecord(dir),
    ])
    const record = withUnknownCounts(RECORD_SCHEMA.parse(JSON.parse(recordText)))
    const activation = ACTIVATION_SCHEMA.parse(JSON.parse(activationText))
    return {
      id,
      dir,
      record,
      activated: wasActivated(activation, record.skills),
      activation,
      diff,
      checks,
    }
  } catch (error) {
    throw new EvalsError('bad-run', `${dir} is not a run folder`, { cause: error })
  }
}

/**
 * Lists a folder's folders.
 *
 * @param dir - The folder, which may not exist.
 * @returns Their names.
 */
export async function foldersIn(dir: string): Promise<string[]> {
  const entries = await readdir(dir, { withFileTypes: true }).catch(() => [])
  return entries.filter((entry) => entry.isDirectory()).map(({ name }) => name)
}

/** Every run in a fixture's folder that isn't a trigger run. */
export interface RunsSoFar {
  /** The full runs, in the order they started and then by name. */
  readonly runs: readonly StoredRun[]
  /** Those a signal cut off, which count for nothing but their cost. */
  readonly interrupted: readonly StoredRun[]
}

/**
 * Reads the runs a fixture has so far, less its trigger runs, whose agents were stopped before their
 * work was done.
 *
 * @param dir - The fixture's folder of runs, `<runs>/<fixture>`; it may not exist.
 * @returns Its full runs and its interrupted ones.
 * @throws EvalsError `bad-run` when a subfolder is not a run folder.
 */
export async function readRunsSoFar(dir: string): Promise<RunsSoFar> {
  const names = await foldersIn(dir)
  const found = await Promise.all(names.map((name) => readRun(join(dir, name), name)))
  const made = found
    .filter(({ record }) => record.trigger === undefined)
    .toSorted(
      (a, b) => a.record.startedAt.localeCompare(b.record.startedAt) || a.id.localeCompare(b.id),
    )
  return {
    runs: made.filter(({ record }) => record.interrupted !== true),
    interrupted: made.filter(({ record }) => record.interrupted === true),
  }
}

/**
 * Reads every full run of a fixture, as {@link readRunsSoFar} does.
 *
 * @param dir - The fixture's folder of runs.
 * @returns Its full runs, at least one.
 * @throws EvalsError `no-runs` when it holds none or doesn't exist, and `bad-run` when a
 *   subfolder is not a run folder.
 */
export async function readRuns(dir: string): Promise<readonly StoredRun[]> {
  const { runs } = await readRunsSoFar(dir)
  if (runs.length === 0) throw new EvalsError('no-runs', `${dir} holds no full runs`)
  return runs
}
