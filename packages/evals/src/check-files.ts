import type { Dirent } from 'node:fs'
import { readdir, stat } from 'node:fs/promises'
import { join, relative } from 'node:path'

import { digestFile, digestTree } from './digest-tree.ts'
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
 * Lists what a folder holds at any depth, less what git ignores.
 *
 * @param dir - The folder.
 * @param exec - Runs git.
 * @param counts - Says which entries count.
 * @returns Their paths relative to the folder, in order.
 */
async function pathsIn(
  dir: string,
  exec: Exec,
  counts: (entry: Dirent) => boolean,
): Promise<string[]> {
  const entries = await readdir(dir, { recursive: true, withFileTypes: true })
  const found = entries
    .filter((entry) => counts(entry))
    .map((entry) => relative(dir, join(entry.parentPath, entry.name)))
  const ignored = await gitIgnored(dir, found, exec)
  return found.filter((path) => !ignored.has(path)).toSorted()
}

/**
 * Digests every file under a folder, at any depth, but links and those git ignores. Fixtures without
 * a `by` in their keep rule are registered under this one.
 *
 * @param dir - The folder; a missing one holds no files.
 * @param exec - Runs git.
 * @returns Each file's SHA-256 hex digest, by path relative to the folder, in path order.
 * @throws EvalsError `command-failed` when git can't tell which files it ignores.
 */
export async function digestFiles(dir: string, exec: Exec): Promise<Record<string, string>> {
  if (!(await isDir(dir))) return {}
  const files = await pathsIn(dir, exec, (entry) => entry.isFile())
  const digests = await Promise.all(
    files.map(async (file) => [file, await digestFile(join(dir, file))] as const),
  )
  return Object.fromEntries(digests)
}

/**
 * Digests what a case's checks can run: every file under a folder but those git ignores, with
 * whether it is executable, and what each link leads to.
 *
 * @param dir - The folder; a missing one holds no files.
 * @param exec - Runs git.
 * @returns Each file's digest, by path relative to the folder.
 * @throws EvalsError `command-failed` when git can't tell which files it ignores.
 */
export async function digestScripts(dir: string, exec: Exec): Promise<Record<string, string>> {
  if (!(await isDir(dir))) return {}
  const paths = await pathsIn(dir, exec, (entry) => entry.isFile() || entry.isSymbolicLink())
  const digests = await Promise.all(
    paths.map(async (path): Promise<[path: string, digest: string][]> => {
      const from = join(dir, path)
      if (await isDir(from)) return digestTree(from, path)
      const { mode } = await stat(from)
      // Only whether it runs, as git keeps it: the rest of a mode is the machine's.
      const runs = (mode & 0o100) === 0 ? 'file' : 'executable'
      return [[path, `${runs} ${await digestFile(from)}`]]
    }),
  )
  return Object.fromEntries(digests.flat())
}
