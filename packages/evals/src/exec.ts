import { EvalsError } from './evals-error.ts'

/** How to run a command: its folder, its whole environment, its input, and how long it may take. */
export interface ExecOptions {
  readonly cwd?: string
  /** Replaces the parent's environment entirely when given. */
  readonly env?: Readonly<Record<string, string>>
  /** What it reads on standard input, which then ends; closed from the start when absent. */
  readonly input?: string
  readonly timeoutMs?: number
  /** Kills it when aborted. */
  readonly signal?: AbortSignal
}

/** What a finished command left behind. */
export interface ExecResult {
  readonly exitCode: number
  readonly stdout: string
  readonly stderr: string
}

/** Runs a command to completion on the input given, or with stdin closed. */
export type Exec = (command: readonly string[], options?: ExecOptions) => Promise<ExecResult>

/**
 * Runs a command as a child process. Its stdin ends after the input, so a CLI never waits on it.
 *
 * @param command - The program and its arguments.
 * @param options - Folder, environment, input and timeout.
 * @returns Its exit code and output; that of a timed-out or killed command is non-zero.
 * @throws EvalsError `not-installed` when the program isn't on the PATH.
 */
export const spawnExec: Exec = async (command, options = {}) => {
  const [program = ''] = command
  const path = options.env?.['PATH'] ?? Bun.env['PATH']
  if (Bun.which(program, path === undefined ? {} : { PATH: path }) === null) {
    throw new EvalsError('not-installed', `${program} isn't on the PATH: install it`)
  }
  const child = Bun.spawn([...command], {
    stdin: options.input === undefined ? 'ignore' : new TextEncoder().encode(options.input),
    stdout: 'pipe',
    stderr: 'pipe',
    ...(options.cwd === undefined ? {} : { cwd: options.cwd }),
    ...(options.env === undefined ? {} : { env: { ...options.env } }),
    ...(options.timeoutMs === undefined ? {} : { timeout: options.timeoutMs }),
    ...(options.signal === undefined ? {} : { signal: options.signal }),
  })
  const texts = [child.stdout, child.stderr].map((stream) => new Response(stream).text())
  const [stdout = '', stderr = ''] = await Promise.all(texts)
  return { exitCode: await child.exited, stdout, stderr }
}
