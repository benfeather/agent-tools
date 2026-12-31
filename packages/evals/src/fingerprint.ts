import { createHash } from 'node:crypto'
import { readdir, readFile, stat } from 'node:fs/promises'
import { join } from 'node:path'

import type { RunRequest } from './describe-run.ts'
import { EvalsError } from './evals-error.ts'
import type { Exec } from './exec.ts'
import type { Harness } from './harness.ts'

/** Each file's permissions and SHA-256 hex digest, by its path. */
export type TreeDigest = Readonly<Record<string, string>>

/**
 * Digests every file under a folder with its permissions, following links as staging a sandbox does.
 *
 * @param dir - The folder.
 * @param prefix - What its files' paths start with.
 * @returns The files' digests, in path order.
 */
async function digestTree(dir: string, prefix: string): Promise<[path: string, digest: string][]> {
  const names = (await readdir(dir)).toSorted()
  const digests = await Promise.all(
    names.map(async (name): Promise<[string, string][]> => {
      const [from, path] = [join(dir, name), `${prefix}/${name}`]
      const found = await stat(from)
      if (found.isDirectory()) return digestTree(from, path)
      const digest = createHash('sha256')
        .update(await readFile(from))
        .digest('hex')
      return [[path, `${(found.mode & 0o777).toString(8)} ${digest}`]]
    }),
  )
  return digests.flat()
}

/** The folders a sandbox stages. */
export interface Stageable {
  readonly skillsDir: string
  readonly skills: readonly string[]
  /** A folder of stub tools, or undefined for none. */
  readonly bin: string | undefined
}

/**
 * Digests the skills and stub tools an agent gets, from their sources or as they were staged: both
 * give the same digests.
 *
 * @param from - The folders.
 * @returns Every file's digest.
 */
export async function digestStaged(from: Stageable): Promise<TreeDigest> {
  const { skillsDir, skills, bin } = from
  const trees = await Promise.all([
    ...skills.toSorted().map((skill) => digestTree(join(skillsDir, skill), `skills/${skill}`)),
    ...(bin === undefined ? [] : [digestTree(bin, 'bin')]),
  ])
  return Object.fromEntries(trees.flat())
}

/**
 * Asks an installed harness for its version.
 *
 * @param harness - The harness.
 * @param exec - Runs its CLI.
 * @returns What it prints.
 * @throws EvalsError `command-failed` when it doesn't say.
 */
export async function cliVersion(harness: Harness, exec: Exec): Promise<string> {
  const [program] = harness.command({ prompt: '', model: '', effort: 'low' })
  const { exitCode, stdout } = await exec([program, '--version'])
  const version = stdout.trim()
  if (exitCode === 0 && version !== '') return version
  throw new EvalsError('command-failed', `${program} --version exited ${exitCode}, naming none`)
}

/** What an agent was given, beyond its request. */
export interface Given {
  readonly staged: TreeDigest
  /** What the harness's CLI says its version is. */
  readonly cli: string
}

/**
 * Fingerprints everything that decides what a run could do: the commit, prompt, thread, cap, stub
 * tools, skills and instructions, and the harness's version, settings, model and effort. Two runs of
 * one fingerprint are repeats of each other, and any others are not. The checks aren't in it, since
 * the agent never sees them.
 *
 * @param request - What is run.
 * @param given - What was staged for it, and by which CLI.
 * @returns A SHA-256 hex digest.
 */
export function fingerprintOf(request: Omit<RunRequest, 'runsDir'>, given: Given): string {
  const { fixture, condition, harness, tier, effort } = request
  const { commit, prompt, thread, maxCalls } = fixture
  const parts = {
    task: { commit, prompt, thread, maxCalls },
    instructions: condition.instructions,
    staged: given.staged,
    harness: {
      name: harness.name,
      cli: given.cli,
      home: harness.home,
      env: harness.env,
      command: harness.command({ prompt: '', model: harness.models[tier], effort }),
    },
  }
  return createHash('sha256').update(JSON.stringify(parts)).digest('hex')
}
