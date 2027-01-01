import { glob, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'

import { EvalsError } from './evals-error.ts'
import type { ExecResult } from './exec.ts'
import type { SessionProgress, TurnLimit, WatchedLimit } from './harness.ts'
import { passOver } from './pass-over.ts'

/** How often a watched agent's log is read; a model call takes seconds. */
const WATCH_MS = 200

/** A session held to a number of turns. */
export interface HeldSession {
  readonly result: ExecResult
  /** Whether the limit ended it. */
  readonly stopped: boolean
  /** How many calls a watched agent made past its last before it was stopped. */
  readonly overshot: number
  /** What its log said in the end, the calls past its last included; undefined when the CLI reports for itself. */
  readonly progress?: SessionProgress
}

/** What running an agent takes: options to add to its command line, and what kills it. */
export type StartAgent = (
  args: readonly string[],
  signal: AbortSignal | undefined,
) => Promise<ExecResult>

/**
 * Reads a watched agent's log. Logs are named by when they began, and the agent's own is the first:
 * any other is a sub-agent's.
 *
 * @param limit - How its log is read.
 * @param home - Its HOME.
 * @returns The log so far, or undefined before there is one.
 */
async function readLog(limit: WatchedLimit, home: string): Promise<string | undefined> {
  const logs = await Array.fromAsync(glob(limit.log, { cwd: home }))
  const [log] = logs.toSorted()
  if (log === undefined) return undefined
  try {
    return await readFile(join(home, log), 'utf8')
  } catch (error) {
    // The log can go between the listing and the read.
    passOver(error, 'ENOENT')
    return undefined
  }
}

/**
 * Runs an agent behind a gate that refuses the tools of any call past its last, stopping it once it
 * has made its calls and would make another. A quick call may still be answered before it is
 * stopped: it can change nothing, what it said is cut, and the session says it was made.
 *
 * @param limit - How its log is read and its tools gated.
 * @param maxTurns - The turns it may make.
 * @param home - Its HOME, which holds the gate's files.
 * @param start - Starts it.
 * @returns How it ended.
 * @throws EvalsError `no-turn-limit` when its log is missing or shows no call it made.
 */
async function watched(
  limit: WatchedLimit,
  maxTurns: number,
  home: string,
  start: StartAgent,
): Promise<HeldSession> {
  const stop = new AbortController()
  const ended = new AbortController()
  const run = async (): Promise<ExecResult> => {
    try {
      return await start(limit.gate(maxTurns).args, stop.signal)
    } finally {
      ended.abort()
    }
  }
  const running = run()
  while (!ended.signal.aborted) {
    // oxlint-disable-next-line eslint/no-await-in-loop -- each look waits for the one before
    const { calls, callsAgain } = limit.progress((await readLog(limit, home)) ?? '')
    if (calls > maxTurns || (calls >= maxTurns && callsAgain)) {
      stop.abort()
      break
    }
    // oxlint-disable-next-line eslint/no-await-in-loop -- the pause ends early with the agent
    await sleep(WATCH_MS, undefined, { signal: ended.signal }).catch(() => undefined)
  }
  const result = await running
  const log = await readLog(limit, home)
  const progress = log === undefined ? undefined : limit.progress(log)
  if (
    log === undefined ||
    progress === undefined ||
    (progress.calls === 0 && result.exitCode === 0)
  ) {
    const [why = 'it said nothing'] = result.stderr.trim().split('\n').slice(-1)
    throw new EvalsError(
      'no-turn-limit',
      `the agent left no log that shows its model calls, so none can say it kept to ${maxTurns}; it exited ${result.exitCode}: ${why}`,
    )
  }
  return {
    result: { ...result, stdout: limit.cut(result.stdout, log, maxTurns) },
    stopped: stop.signal.aborted || progress.calls > maxTurns,
    overshot: Math.max(0, progress.calls - maxTurns),
    progress,
  }
}

/**
 * Runs an agent held to a number of turns, by its CLI's own option or by watching its log.
 *
 * @param limit - How its harness is held.
 * @param maxTurns - The turns it may make.
 * @param home - Its HOME.
 * @param start - Starts it.
 * @returns How it ended, and whether the limit ended it.
 */
export async function runHeld(
  limit: TurnLimit,
  maxTurns: number,
  home: string,
  start: StartAgent,
): Promise<HeldSession> {
  if ('log' in limit) return watched(limit, maxTurns, home, start)
  const result = await start([limit.flag, String(maxTurns)], undefined)
  return { result, stopped: limit.reached(result.stdout), overshot: 0 }
}
