import { assertCredential } from './build-sandbox.ts'
import { EvalsError } from './evals-error.ts'
import type { Exec } from './exec.ts'
import type { Harness } from './harness.ts'
import type { AgentContext } from './start-agent.ts'

/**
 * Asks an installed harness for its version.
 *
 * @param harness - The harness.
 * @param exec - Runs its CLI.
 * @returns What it prints.
 * @throws EvalsError `not-installed` when there is no such CLI, saying how to install it, and
 *   `command-failed` when it doesn't say.
 */
export async function cliVersion(harness: Harness, exec: Exec): Promise<string> {
  const [program] = harness.command({ prompt: '', model: '', effort: 'low' })
  const { exitCode, stdout } = await exec([program, '--version']).catch((error: unknown) => {
    if (!(error instanceof EvalsError) || error.reason !== 'not-installed') throw error
    const how =
      harness.npmPackage === undefined ? '' : `, such as with npm i -g ${harness.npmPackage}`
    throw new EvalsError(
      'not-installed',
      `the ${harness.name} harness needs its CLI, ${program}, on the PATH: install it${how}`,
    )
  })
  const version = stdout.trim()
  if (exitCode === 0 && version !== '') return version
  throw new EvalsError('command-failed', `${program} --version exited ${exitCode}, naming none`)
}

/**
 * Asks a harness that is about to run for its version, once it has something to authenticate with.
 * The credential comes first: without one no CLI could run, installed or not.
 *
 * @param harness - The harness.
 * @param context - The parent environment, and what runs its CLI.
 * @returns What it prints.
 * @throws EvalsError `no-credential` when it has none, and as {@link cliVersion} does.
 */
export async function readyCli(
  harness: Harness,
  context: Pick<AgentContext, 'exec' | 'parentEnv'>,
): Promise<string> {
  await assertCredential(harness, context.parentEnv)
  return cliVersion(harness, context.exec)
}
