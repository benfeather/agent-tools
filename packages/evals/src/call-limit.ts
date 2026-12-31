import { glob, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'

import type { ExecResult } from './exec.ts'
import type { SessionProgress, TurnLimit, WatchedLimit } from './harness.ts'

/** How often a watched agent's log is read; a model call takes seconds. */
const WATCH_MS = 200

/** A session held to a number of turns. */
export interface HeldSession {
  readonly result: ExecResult
  /** Whether the limit ended it. */
  readonly stopped: boolean
  /** What its log said when it was stopped; undefined when the CLI reports for itself. */
  readonly progress?: SessionProgress
}

/** What running an agent takes: options to add to its command line, and what kills it. */
export type StartAgent = (
  args: readonly string[],
  signal: AbortSignal | undefined,
) => Promise<ExecResult>

/**
 * Reads how far a watched agent has come. Logs are named by when they began, and the agent's own is
 * the first: any other is a sub-agent's.
 *
 * @param limit - How its log is read.
 * @param home - Its HOME.
 * @returns Its progress, or undefined before it has a log.
 */
async function progressOf(limit: WatchedLimit, home: string): Promise<SessionProgress | undefined> {
  const logs = await Array.fromAsync(glob(limit.log, { cwd: home }))
  const [log] = logs.toSorted()
  return log === undefined ? undefined : limit.progress(await readFile(join(home, log), 'utf8'))
}

/**
 * Runs an agent, stopping it once it has made its turns and would call the model again.
 *
 * @param limit - How its log is read.
 * @param maxTurns - The turns it may make.
 * @param home - Its HOME.
 * @param start - Starts it.
 * @returns How it ended.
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
      return await start([], stop.signal)
    } finally {
      ended.abort()
    }
  }
  const running = run()
  let progress: SessionProgress | undefined
  while (!ended.signal.aborted) {
    // oxlint-disable-next-line eslint/no-await-in-loop -- each look waits for the one before
    const seen = await progressOf(limit, home)
    if (seen !== undefined && seen.calls >= maxTurns && seen.callsAgain) {
      progress = seen
      stop.abort()
      break
    }
    // oxlint-disable-next-line eslint/no-await-in-loop -- the pause ends early with the agent
    await sleep(WATCH_MS, undefined, { signal: ended.signal }).catch(() => undefined)
  }
  const result = await running
  return progress === undefined ? { result, stopped: false } : { result, stopped: true, progress }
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
  return { result, stopped: limit.reached(result.stdout) }
}
