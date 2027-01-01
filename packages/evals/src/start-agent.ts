import { type HeldSession, runHeld, type StartAgent } from './call-limit.ts'
import type { Sandbox } from './build-sandbox.ts'
import { EvalsError } from './evals-error.ts'
import type { Exec } from './exec.ts'
import type { AgentRequest, Harness, TurnGate } from './harness.ts'
import type { Condition } from './load-condition.ts'
import type { Seal } from './seal.ts'
import type { Thread } from './thread.ts'

/** How a session's agent is sealed. */
export interface SealWanted {
  readonly seal: Seal
  /** A missing folder to make its `/tmp`. */
  readonly tmpDir: string
  /** Whether to refuse the session rather than run it unsealed. */
  readonly required?: boolean
}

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
  /** Hides the rest of the machine from the agent, or undefined to leave it unsealed. */
  readonly sealing: SealWanted | undefined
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
 * @param session - Its harness, and the limit and thread it would have.
 * @throws EvalsError `no-turn-limit` when it has a limit its harness can't be held to, and
 *   `no-replay` when it has a thread its harness can't carry on.
 */
export function assertAble(session: Pick<AgentSession, 'harness' | 'maxTurns' | 'thread'>): void {
  const { harness, maxTurns, thread } = session
  if (maxTurns !== undefined && harness.turnLimit === undefined) {
    throw new EvalsError('no-turn-limit', `${harness.name} can't be told to stop after some turns`)
  }
  if (thread !== undefined && harness.replay === undefined) {
    const why = harness.noReplay === undefined ? '' : `: ${harness.noReplay}`
    throw new EvalsError('no-replay', `${harness.name} can't carry on a thread it never had${why}`)
  }
}

/**
 * Lays out the thread the agent carries on, as its CLI saves one.
 *
 * @param session - The session.
 * @returns The files for its HOME; none for a fresh thread.
 */
function threadFiles(session: AgentSession): Readonly<Record<string, string>> {
  const { harness, thread, cwd, request } = session
  if (thread === undefined || harness.replay === undefined) return {}
  return harness.replay.files(thread, { cwd, model: request.model })
}

/**
 * Finds what gates the agent's tools once its turns are made.
 *
 * @param session - The session.
 * @returns The gate, or undefined when it has no limit or its CLI holds itself to one.
 */
function gateOf(session: AgentSession): TurnGate | undefined {
  const { harness, maxTurns } = session
  if (maxTurns === undefined || harness.turnLimit === undefined) return undefined
  return 'gate' in harness.turnLimit ? harness.turnLimit.gate(maxTurns) : undefined
}

/**
 * Lists what the agent's HOME holds for this session beyond its condition: its thread, and the gate
 * on its tools.
 *
 * @param session - The session.
 * @returns The files, by path relative to its HOME.
 */
export function sessionFiles(session: AgentSession): Readonly<Record<string, string>> {
  return { ...threadFiles(session), ...gateOf(session)?.files }
}

/**
 * Refuses to start an agent whose gate can't run where the agent will.
 *
 * @param session - The session.
 * @param context - The agent's environment, and what runs commands, sealed when the agent is.
 * @throws EvalsError `no-turn-limit` when the CLI has no such gate or the gate's program is missing.
 */
async function assertGateRuns(
  session: AgentSession,
  context: Pick<AgentContext, 'exec'> & { readonly sandbox: Sandbox },
): Promise<void> {
  const gate = gateOf(session)
  if (gate === undefined) return
  const { program, supported } = gate
  const { exec, sandbox } = context
  const options = { cwd: session.cwd, env: sandbox.env }
  const [{ exitCode }, help] = await Promise.all([
    exec(['sh', '-c', `command -v ${program}`], options),
    exec(supported.command, options),
  ])
  if (help.exitCode !== 0 || !help.stdout.includes(supported.shows)) {
    throw new EvalsError(
      'no-turn-limit',
      `${session.harness.name} is held to its turns by a hook, and the installed CLI has no ${supported.shows}`,
    )
  }
  if (exitCode !== 0) {
    throw new EvalsError(
      'no-turn-limit',
      `${session.harness.name} is held to its turns by a hook that needs ${program} on the agent's PATH`,
    )
  }
}

/**
 * Runs the session's agent, held to its turn limit if it has one.
 *
 * @param session - The session.
 * @param command - Its harness's command line.
 * @param context - The agent's HOME and environment, what runs commands, sealed when the agent is, and
 *   what may cut it short.
 * @returns How it ended.
 * @throws EvalsError `interrupted` when it was cut short before it started, and `no-turn-limit` when
 *   what holds it to its turns can't run.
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
  await assertGateRuns(session, context)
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
    ? { result: await start([], undefined), stopped: false, overshot: 0 }
    : runHeld(harness.turnLimit, maxTurns, sandbox.home, start)
}
