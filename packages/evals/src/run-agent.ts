import { type Activation, activationLog, invokedSkills } from './activation-log.ts'
import { buildSandbox, type Sandbox, settleFiles } from './build-sandbox.ts'
import { EVALS_VARS } from './evals-vars.ts'
import type { ExecResult } from './exec.ts'
import { skillsToLoad } from './list-skills.ts'
import type { Seal, Sealing } from './seal.ts'
import { errorHolds, type HoldsSecret } from './secrets.ts'
import { sealAgent } from './seal-agent.ts'
import {
  type AgentContext,
  type AgentSession,
  assertAble,
  sessionFiles,
  startAgent,
} from './start-agent.ts'
import { EMPTY_TRANSCRIPT, type Transcript } from './transcript.ts'

/** How long an agent may run before it is killed and the run recorded as it stands. */
export const AGENT_TIMEOUT_MS = 30 * 60 * 1000

/** What a session showed that nothing is known of. */
const { toolCalls: _, ...UNKNOWN } = EMPTY_TRANSCRIPT

/** A command line. */
type Command = Parameters<typeof startAgent>[1]

/** What a session's process and transcript showed. */
export interface AgentOutcome {
  readonly result: ExecResult
  readonly durationMs: number
  readonly transcript: Omit<Transcript, 'toolCalls'>
  readonly activation: readonly Activation[]
  /** Whether the session's turn limit ended it. */
  readonly stoppedAtLimit: boolean
  /** How many model calls it made past the limit before it was stopped. */
  readonly overshot: number
  /** A digest of each skill and stub tool file it was given. */
  readonly staged: Sandbox['staged']
  /** Whether a signal cut the session off. */
  readonly interrupted: boolean
  /** Why the agent could read the rest of the machine, or null when it was sealed. */
  readonly sealRefusal: string | null
  /** Tells whether a text holds a credential the agent was given. */
  readonly holdsSecret: HoldsSecret
  /** Whether the session failed with an error that held a credential, so that the rest here is blank. */
  readonly secretError: boolean
}

/** What a run reaches outside itself. */
export interface RunContext extends AgentContext {
  /** Hides the rest of the machine from the agent; a run it refuses is made and recorded unsealed. */
  readonly seal: Seal
}

/**
 * Runs a session's agent in the sandbox built for it, and reads what it left.
 *
 * @param session - The session.
 * @param sandbox - Its HOME and environment.
 * @param context - Commands, clock and parent environment, and how the agent is sealed.
 * @returns What happened.
 * @throws EvalsError as {@link runAgent} does once the sandbox is built.
 */
async function runIn(
  session: AgentSession,
  sandbox: Sandbox,
  context: AgentContext & { readonly sealing: Sealing; readonly command: Command },
): Promise<AgentOutcome> {
  const { harness, condition, request } = session
  const { sealing, command } = context
  const exec = 'exec' in sealing ? sealing.exec : context.exec
  const listed = await skillsToLoad(session, sandbox.env, exec)
  const started = context.now().getTime()
  const held = await startAgent(session, command, {
    ...context,
    exec,
    sandbox,
  })
  const { result, stopped, overshot, progress } = held
  const durationMs = context.now().getTime() - started
  const holdsSecret = await sandbox.secretTest()
  const { toolCalls, ...transcript } = harness.parseTranscript(result.stdout, sandbox.skillsRoot)
  const activation = activationLog(
    toolCalls,
    { home: sandbox.home, skillsDir: harness.home.skillsDir, skills: condition.skills },
    invokedSkills(request.prompt, harness.skillMention, condition.skills),
  )
  return {
    result,
    durationMs,
    transcript: {
      ...transcript,
      ...(progress && { turns: progress.calls, tokens: progress.tokens }),
      visibleSkills: transcript.visibleSkills ?? listed,
    },
    activation,
    stoppedAtLimit: stopped,
    overshot,
    staged: sandbox.staged,
    interrupted: context.stop?.aborted === true,
    sealRefusal: 'refusal' in sealing ? sealing.refusal : null,
    holdsSecret,
    secretError: false,
  }
}

/**
 * Runs one headless agent session in a sandbox HOME built from the condition, with what the
 * harness switches on by default switched off, then reads its transcript and which skill files
 * it opened, the prompt's invoked skills among them. The agent and its skills listing run sealed
 * when the session asks and the machine can. When the session asks, a harness with a
 * skills listing is asked first which skills it will load, and the session is refused before the
 * agent starts unless they are exactly the condition's.
 *
 * @param session - Harness, condition, request and folders.
 * @param context - Commands, clock and parent environment.
 * @returns What happened; a failing agent is an outcome, not an error.
 * @throws EvalsError `no-credential` when the parent has no credential for the harness or its login
 * file can't be read as one, before the agent starts or after,
 * `bad-condition` when its settle probe can't isolate the condition, `command-failed` when its
 * settle probe or skills listing fails, or `stray-skills` or `missing-skills`, before the agent
 * starts, when its skills listing shows skills other than the condition's, or `no-turn-limit` or
 * `no-replay` when the session has a limit or a thread its harness can't take, or `not-sealed` when
 * it must be sealed and can't be. An error that holds the credential is an outcome too, without it.
 */
export async function runAgent(
  session: AgentSession,
  context: AgentContext,
): Promise<AgentOutcome> {
  const { harness, condition, cwd, bin, homeDir } = session
  assertAble(session)
  const settled = await settleFiles(harness, condition.skills, context.parentEnv, context.exec)
  const sandbox = await buildSandbox({
    files: { ...settled, ...sessionFiles(session) },
    condition,
    harness,
    dir: homeDir,
    parentEnv: context.parentEnv,
    shell: { bin, vars: { [EVALS_VARS.worktree]: cwd } },
  })
  const command = harness.command(session.request)
  const sealing = await sealAgent(session, sandbox, command[0], context.exec)
  const started = context.now().getTime()
  try {
    return await runIn(session, sandbox, { ...context, sealing, command })
  } catch (error) {
    const holdsSecret = await sandbox.secretTest()
    if (!errorHolds(error, holdsSecret)) throw error
    return {
      result: { exitCode: 1, stdout: '', stderr: '' },
      durationMs: context.now().getTime() - started,
      transcript: UNKNOWN,
      activation: [],
      stoppedAtLimit: false,
      overshot: 0,
      staged: sandbox.staged,
      interrupted: context.stop?.aborted === true,
      sealRefusal: 'refusal' in sealing ? sealing.refusal : null,
      holdsSecret,
      secretError: true,
    }
  }
}
