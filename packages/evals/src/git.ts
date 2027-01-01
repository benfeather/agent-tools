import { EvalsError } from './evals-error.ts'
import type { Exec, ExecOptions } from './exec.ts'

/**
 * Runs git, failing loudly.
 *
 * @param exec - Runs commands.
 * @param args - git's arguments.
 * @param options - Folder, environment, input and timeout.
 * @returns git's stdout.
 * @throws EvalsError `command-failed` when git exits non-zero.
 */
export async function git(
  exec: Exec,
  args: readonly string[],
  options?: ExecOptions,
): Promise<string> {
  const { exitCode, stdout, stderr } = await exec(['git', ...args], options)
  if (exitCode !== 0) {
    throw new EvalsError(
      'command-failed',
      `git ${args.join(' ')} exited ${exitCode}: ${stderr.trim()}`,
    )
  }
  return stdout
}
