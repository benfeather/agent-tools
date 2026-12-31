import { type HeldSession, runHeld, type StartAgent } from './call-limit.ts'
import type { Sandbox } from './build-sandbox.ts'
import { EvalsError } from './evals-error.ts'
import type { Exec } from './exec.ts'
import type { AgentRequest, Harness } from './harness.ts'
import type { Condition } from './load-condition.ts'
import type { Seal } from './seal.ts'
import type { Thread } from './thread.ts'

/** One headless session: the harness, the condition it sees, and where it works. */
export interface AgentSession {
  readonly harness: Harness
  readonly condition: Condition
  readonly request: AgentRequest
  /** The worktree the agent works in; its shell gets it as `EVALS_WORKTREE`. */
  readonly cwd: string
  /** A folder of stub tools put first on the agent's `PATH`, or undefined for none. */
  readonly bin: string | undefined
  /** An empty or missing folder for the sandbox HOME. */
  readonly homeDir: string
  /** How long the agent may run before it is killed and the session ends as it stands. */
  readonly timeoutMs: number
  /** Stops the agent after this many turns, on a harness with a `turnLimit`; undefined for no limit. */
  readonly maxTurns?: number | undefined
  /** What was said and done before the prompt, on a harness with a `replay`; undefined for a fresh thread. */
  readonly thread?: Thread | undefined
  /** Whether to ask the harness which skills it will load, and refuse a mismatch, before the agent starts. */
  readonly listSkillsFirst: boolean
  /** Hides the rest of the machine from the agent, with a missing folder to make its `/tmp`; undefined leaves it unsealed. */
  readonly sealing: { readonly seal: Seal; readonly tmpDir: string } | undefined
}

/** What a session reaches outside itself. */
export interface AgentContext {
  readonly exec: Exec
  readonly now: () => Date
  /** The environment the harness would otherwise inherit; only its tools and credential carry over. */
  readonly parentEnv: Readonly<Record<string, string | undefined>>
  /** Kills the agent when aborted, so that a run cut short is still recorded. */
  readonly stop?: AbortSignal
}

/**
 * Refuses a session that asks its harness for what it can't do.
 *
 * @param session - The session.
 * @throws EvalsError `no-turn-limit` when it has a limit its harness can't be held to, and
 *   `no-replay` when it has a thread its harness can't carry on.
 */
export function assertAble(session: AgentSession): void {
  const { harness, maxTurns, thread } = session
  if (maxTurns !== undefined && harness.turnLimit === undefined) {
    throw new EvalsError('no-turn-limit', `${harness.name} can't be told to stop after some turns`)
  }
  if (thread !== undefined && harness.replay === undefined) {
    throw new EvalsError('no-replay', `${harness.name} can't carry on a thread it never had`)
  }
}

/**
 * Lays out the thread the agent carries on, as its CLI saves one.
 *
 * @param session - The session.
 * @returns The files for its HOME; none for a fresh thread.
 */
export function threadFiles(session: AgentSession): Readonly<Record<string, string>> {
  const { harness, thread, cwd, request } = session
  if (thread === undefined || harness.replay === undefined) return {}
  return harness.replay.files(thread, { cwd, model: request.model })
}

/**
 * Runs the session's agent, held to its turn limit if it has one.
 *
 * @param session - The session.
 * @param command - Its harness's command line.
 * @param context - The agent's HOME and environment, what runs commands, sealed when the agent is, and
 *   what may cut it short.
 * @returns How it ended.
 * @throws EvalsError `interrupted` when it was cut short before it started.
 */
export async function startAgent(
  session: AgentSession,
  command: readonly string[],
  context: Pick<AgentContext, 'exec' | 'stop'> & { readonly sandbox: Sandbox },
): Promise<HeldSession> {
  const { harness, request, cwd, timeoutMs, maxTurns, thread } = session
  const { sandbox } = context
  if (context.stop?.aborted === true) {
    throw new EvalsError('interrupted', 'the run was stopped before its agent started')
  }
  const start: StartAgent = (limitArgs, signal) => {
    const signals = [context.stop, signal].filter((each) => each !== undefined)
    const replayArgs = thread === undefined ? [] : (harness.replay?.args ?? [])
    return context.exec([...command, ...limitArgs, ...replayArgs], {
      cwd,
      env: sandbox.env,
      input: request.prompt,
      timeoutMs,
      ...(signals.length === 0 ? {} : { signal: AbortSignal.any(signals) }),
    })
  }
  return maxTurns === undefined || harness.turnLimit === undefined
    ? { result: await start([], undefined), stopped: false }
    : runHeld(harness.turnLimit, maxTurns, sandbox.home, start)
}
