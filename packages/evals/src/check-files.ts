import { readdir, stat } from 'node:fs/promises'
import { join } from 'node:path'

import { digestFile } from './digest-tree.ts'
import { EvalsError } from './evals-error.ts'
import type { Exec } from './exec.ts'

/** `git check-ignore`'s exit code when it ignores none of the paths it was given. */
const NONE_IGNORED = 1

/**
 * Tells whether a path is a folder.
 *
 * @param path - The path.
 * @returns True for a folder; false for anything else or nothing.
 */
export function isDir(path: string): Promise<boolean> {
  return stat(path).then(
    (found) => found.isDirectory(),
    () => false,
  )
}

/**
 * Finds which of a folder's files git ignores, such as a `__pycache__` a check script left.
 * A folder outside any work tree ignores none, and so does one git ignores as a whole, so a
 * fixture kept in an ignored folder still has every file counted.
 *
 * @param dir - The folder.
 * @param files - Its files, relative to it.
 * @param exec - Runs git.
 * @returns The ignored files, as given.
 * @throws EvalsError `command-failed` when git can't tell.
 */
async function gitIgnored(
  dir: string,
  files: readonly string[],
  exec: Exec,
): Promise<ReadonlySet<string>> {
  const inside = await exec(['git', '-C', dir, 'rev-parse', '--is-inside-work-tree'])
  if (inside.exitCode !== 0) return new Set()
  const result = await exec([
    'git',
    '-C',
    dir,
    '-c',
    'core.quotePath=false',
    'check-ignore',
    '--',
    '.',
    ...files,
  ])
  if (result.exitCode === NONE_IGNORED) return new Set()
  if (result.exitCode !== 0) {
    throw new EvalsError(
      'command-failed',
      `git check-ignore in ${dir} exited ${result.exitCode}: ${result.stderr.trim()}`,
    )
  }
  const ignored = new Set(result.stdout.split('\n').filter((path) => path !== ''))
  return ignored.has('.') ? new Set() : ignored
}

/**
 * Lists the files and links under a folder, at any depth, without following a link. Bun's recursive
 * `readdir` does follow one to a folder, and git refuses a path beyond a link.
 *
 * @param dir - The folder.
 * @returns Their paths relative to the folder.
 */
async function entriesIn(dir: string): Promise<string[]> {
  const entries = await readdir(dir, { withFileTypes: true })
  const found = await Promise.all(
    entries.map(async (entry) => {
      if (entry.isDirectory()) {
        return (await entriesIn(join(dir, entry.name))).map((path) => join(entry.name, path))
      }
      return entry.isFile() || entry.isSymbolicLink() ? [entry.name] : []
    }),
  )
  return found.flat()
}

/**
 * Lists the files a folder's scripts can run: those under it, and those its links lead to wherever
 * they are, less what git ignores. A linked folder's own repo says what is ignored in it.
 *
 * @param dir - The folder.
 * @param exec - Runs git.
 * @returns Their paths relative to the folder, through its links.
 * @throws EvalsError `command-failed` when git can't tell which files it ignores.
 */
async function filesIn(dir: string, exec: Exec): Promise<string[]> {
  const entries = await entriesIn(dir)
  const ignored = await gitIgnored(dir, entries, exec)
  const found = await Promise.all(
    entries
      .filter((path) => !ignored.has(path))
      .map(async (path) => {
        const from = join(dir, path)
        if (!(await isDir(from))) return [path]
        return (await filesIn(from, exec)).map((inner) => join(path, inner))
      }),
  )
  return found.flat()
}

/**
 * Digests each file a folder's scripts can run.
 *
 * @param dir - The folder; a missing one holds no files.
 * @param exec - Runs git.
 * @param digest - Digests one file, by its full path.
 * @returns The digests, by path relative to the folder, in path order.
 * @throws EvalsError `command-failed` when git can't tell which files it ignores.
 */
async function digestEach(
  dir: string,
  exec: Exec,
  digest: (file: string) => Promise<string>,
): Promise<Record<string, string>> {
  if (!(await isDir(dir))) return {}
  const files = (await filesIn(dir, exec)).toSorted()
  const digests = await Promise.all(
    files.map(async (file) => [file, await digest(join(dir, file))] as const),
  )
  return Object.fromEntries(digests)
}

/**
 * Digests what a fixture's checks can run: every file under a folder or behind its links, but those
 * git ignores. Fixtures without a `by` in their keep rule are registered under this one.
 *
 * @param dir - The folder; a missing one holds no files.
 * @param exec - Runs git.
 * @returns Each file's SHA-256 hex digest, by path relative to the folder, in path order.
 * @throws EvalsError `command-failed` when git can't tell which files it ignores.
 */
export function digestFiles(dir: string, exec: Exec): Promise<Record<string, string>> {
  return digestEach(dir, exec, digestFile)
}

/**
 * Digests what a case's checks can run: the files `digestFiles` does, each with whether it is
 * executable.
 *
 * @param dir - The folder; a missing one holds no files.
 * @param exec - Runs git.
 * @returns Each file's digest, by path relative to the folder, in path order.
 * @throws EvalsError `command-failed` when git can't tell which files it ignores.
 */
export function digestScripts(dir: string, exec: Exec): Promise<Record<string, string>> {
  return digestEach(dir, exec, async (file) => {
    const { mode } = await stat(file)
    // Only whether it runs, as git keeps it: the rest of a mode is the machine's.
    const runs = (mode & 0o100) === 0 ? 'file' : 'executable'
    return `${runs} ${await digestFile(file)}`
  })
}
