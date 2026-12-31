import { type Activation, activationLog, invokedSkills } from './activation-log.ts'
import { buildSandbox, type Sandbox, settleFiles } from './build-sandbox.ts'
import { EVALS_VARS } from './evals-vars.ts'
import type { Exec, ExecResult } from './exec.ts'
import type { Harness } from './harness.ts'
import { assertSawCondition } from './load-condition.ts'
import type { Seal } from './seal.ts'
import { sealAgent } from './seal-agent.ts'
import {
  type AgentContext,
  type AgentSession,
  assertAble,
  sessionFiles,
  startAgent,
} from './start-agent.ts'
import type { Transcript } from './transcript.ts'

/** How long an agent may run before it is killed and the run recorded as it stands. */
export const AGENT_TIMEOUT_MS = 30 * 60 * 1000

/** How long a harness's skills listing may run. */
const LISTING_TIMEOUT_MS = 60 * 1000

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
}

/** What a run reaches outside itself. */
export interface RunContext extends AgentContext {
  /** Hides the rest of the machine from the agent; a run it refuses is made and recorded unsealed. */
  readonly seal: Seal
}

/**
 * Lists the skills the harness will load where the agent will run, with the agent's environment
 * less its credential variables, so the listing can't call a model.
 *
 * @param harness - The harness.
 * @param cwd - The agent's folder.
 * @param env - The agent's environment.
 * @param exec - Runs the listing.
 * @returns The skills it lists, or null when the harness has no listing.
 * @throws EvalsError `command-failed` when the listing names none.
 */
async function listSkills(
  harness: Harness,
  cwd: string,
  env: Readonly<Record<string, string>>,
  exec: Exec,
): Promise<readonly string[] | null> {
  const listing = harness.skillsListing
  if (listing === undefined) return null
  const uncredentialed = Object.fromEntries(
    Object.entries(env).filter(([name]) => !harness.credentialVars.includes(name)),
  )
  const result = await exec(listing.command, {
    cwd,
    env: uncredentialed,
    timeoutMs: LISTING_TIMEOUT_MS,
  })
  return listing.parse(result)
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
 * @throws EvalsError `no-credential` when the parent has no credential for the harness,
 * `bad-condition` when its settle probe can't isolate the condition, `command-failed` when its
 * settle probe or skills listing fails, or `stray-skills` or `missing-skills`, before the agent
 * starts, when its skills listing shows skills other than the condition's, or `no-turn-limit` or
 * `no-replay` when the session has a limit or a thread its harness can't take, or `not-sealed` when
 * it must be sealed and can't be.
 */
export async function runAgent(
  session: AgentSession,
  context: AgentContext,
): Promise<AgentOutcome> {
  const { harness, condition, request, cwd, bin, homeDir } = session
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
  const command = harness.command(request)
  const sealing = await sealAgent(session, sandbox, command[0], context.exec)
  const exec = 'exec' in sealing ? sealing.exec : context.exec
  const listed = session.listSkillsFirst ? await listSkills(harness, cwd, sandbox.env, exec) : null
  assertSawCondition(condition, listed)
  const started = context.now().getTime()
  const held = await startAgent(session, command, {
    ...context,
    exec,
    sandbox,
  })
  const { result, stopped, overshot, progress } = held
  const durationMs = context.now().getTime() - started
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
  }
}
