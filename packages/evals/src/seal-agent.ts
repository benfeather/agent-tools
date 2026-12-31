import { mkdir } from 'node:fs/promises'

import type { Sandbox } from './build-sandbox.ts'
import { EvalsError } from './evals-error.ts'
import type { Exec } from './exec.ts'
import type { Sealing } from './seal.ts'
import type { AgentSession } from './start-agent.ts'

/**
 * Seals the session's agent off from the machine: it sees its worktree and its HOME, and none of
 * the machine's homes, temp files or repos. A harness on the parent's login file isn't sealed: it
 * saves a refreshed login by replacing that file, and a refresh that isn't saved signs the user out.
 *
 * @param session - The session.
 * @param sandbox - Its HOME and environment.
 * @param program - The harness's program.
 * @param exec - Runs commands unsealed.
 * @returns How to run the agent sealed, or why it can't be.
 */
async function trySeal(
  session: AgentSession,
  sandbox: Sandbox,
  program: string,
  exec: Exec,
): Promise<Sealing> {
  const { sealing, harness, cwd } = session
  if (sealing === undefined) return { refusal: 'the session asked for no seal' }
  if (sandbox.usesLogin) {
    const vars = harness.credentialVars.join(' or ')
    return { refusal: `${harness.name} runs on your login file, which it rewrites: set ${vars}` }
  }
  await mkdir(sealing.tmpDir)
  return sealing.seal({
    folders: [cwd, sandbox.home],
    tmpDir: sealing.tmpDir,
    env: sandbox.env,
    program,
    exec,
  })
}

/**
 * Seals the session's agent as {@link trySeal} does, insisting on it where the session does.
 *
 * @param session - The session.
 * @param sandbox - Its HOME and environment.
 * @param program - The harness's program.
 * @param exec - Runs commands unsealed.
 * @returns How to run the agent sealed, or why it can't be.
 * @throws EvalsError `not-sealed` when it can't be and the session requires it.
 */
export async function sealAgent(
  session: AgentSession,
  sandbox: Sandbox,
  program: string,
  exec: Exec,
): Promise<Sealing> {
  const sealing = await trySeal(session, sandbox, program, exec)
  if (session.sealing?.required === true && 'refusal' in sealing) {
    throw new EvalsError('not-sealed', `a proof's agents must run sealed: ${sealing.refusal}`)
  }
  return sealing
}
