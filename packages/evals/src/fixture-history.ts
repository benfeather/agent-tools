import { lstat, mkdir, mkdtemp, readdir, readlink, realpath, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, relative, sep } from 'node:path'

import { EvalsError } from './evals-error.ts'
import type { Exec } from './exec.ts'
import { git } from './git.ts'
import { inSequence } from './in-sequence.ts'
import { type Fixture, loadFixture } from './load-fixture.ts'

/** What a fixture's registration is read from. Its `bin/` isn't, so a link there may lead anywhere. */
const REGISTERED = ['fixture.json', 'prompt.md', 'rubric.md', 'thread.json', 'checks']

/** `git ls-files --stage`'s mode for a symbolic link. */
const LINK_MODE = '120000'

/** A fixture's committed versions. */
export interface History {
  /** Their folders are gone, so they can be compared, not run. */
  readonly versions: readonly Fixture[]
  /** Why each version whose links git can't follow was left out. */
  readonly unreadable: readonly string[]
}

/** A scratch copy of a fixture's whole repo, moved from commit to commit. */
interface Checkout {
  /** The copy's real path. */
  readonly root: string
  /** The fixture's folder, relative to it. */
  readonly prefix: string
  /** Runs git in the repo, on the copy and an index of its own, so the repo's stay untouched. */
  readonly run: (...args: readonly string[]) => Promise<string>
}

/** A commit as the history reads it. */
interface Visit {
  readonly versions: readonly Fixture[]
  readonly unreadable: readonly string[]
  /** The paths outside the fixture that decide what its links lead to. */
  readonly outside: readonly string[]
}

/**
 * Finds what the links at or under a path lead to, at any depth.
 *
 * @param root - The checkout's real path.
 * @param path - A path in it; a missing one leads nowhere.
 * @param seen - The targets already followed, which this adds to.
 * @throws EvalsError `bad-fixture` for a link to nothing in the checkout.
 */
async function followLinks(root: string, path: string, seen: Set<string>): Promise<void> {
  const found = await lstat(path).catch(() => undefined)
  if (found?.isDirectory() === true) {
    await inSequence(await readdir(path), (name) => followLinks(root, join(path, name), seen))
  }
  if (found?.isSymbolicLink() !== true) return
  const target = await realpath(path).catch(() => undefined)
  if (target === undefined || relative(root, target).split(sep)[0] === '..') {
    throw new EvalsError(
      'bad-fixture',
      `${relative(root, path)} links to ${await readlink(path)}, which is outside the repository or not committed in it`,
    )
  }
  if (seen.has(target)) return
  seen.add(target)
  await followLinks(root, target, seen)
}

/**
 * Lists the paths outside the fixture whose history is also the fixture's: what its links lead to,
 * and, when there is any, every link in the repo, since one may lie on the way there.
 *
 * @param checkout - The checkout, at a commit.
 * @returns The paths, relative to the repo.
 * @throws EvalsError `bad-fixture` for a link to nothing in the checkout.
 */
async function outsidePaths(checkout: Checkout): Promise<string[]> {
  const { root, prefix, run } = checkout
  const dir = join(root, prefix)
  const targets = new Set<string>()
  await inSequence(REGISTERED, (name) => followLinks(root, join(dir, name), targets))
  const outside = [...targets].filter((target) => relative(dir, target).split(sep)[0] === '..')
  if (outside.length === 0) return []
  const staged = (await run('ls-files', '--stage', '-z')).split('\0')
  const links = staged.filter((entry) => entry.startsWith(LINK_MODE))
  return [
    ...outside.map((target) => relative(root, target) || '.'),
    ...links.map((entry) => entry.slice(entry.indexOf('\t') + 1)),
  ]
}

/**
 * Reads the fixture as a commit holds it.
 *
 * @param checkout - The checkout, which this moves to the commit.
 * @param commit - The commit.
 * @param exec - Runs git.
 * @returns Its version, or none when the commit holds no valid one.
 */
async function visit(checkout: Checkout, commit: string, exec: Exec): Promise<Visit> {
  const { root, prefix, run } = checkout
  const move = ['read-tree', '--reset', '-u', '--no-sparse-checkout', '--no-recurse-submodules']
  await run(...move, commit)
  try {
    const outside = await outsidePaths(checkout)
    const versions = await loadFixture(join(root, prefix), exec).then(
      (fixture) => [fixture],
      () => [],
    )
    return { versions, unreadable: [], outside }
  } catch (error) {
    if (!(error instanceof EvalsError) || error.reason !== 'bad-fixture') throw error
    return {
      versions: [],
      unreadable: [`at ${commit.slice(0, 12)}, ${error.message}`],
      outside: [],
    }
  }
}

/**
 * Visits every commit that changed the fixture, or a path its links lead to in any version.
 *
 * @param checkout - The checkout.
 * @param exec - Runs git.
 * @returns What each commit holds.
 */
async function visitAll(checkout: Checkout, exec: Exec): Promise<Visit[]> {
  const { prefix, run } = checkout
  const paths = new Set([prefix || '.'])
  const visits = new Map<string, Visit>()
  const log = ['log', '--all', '--full-history', '--format=%H', 'HEAD', '--']
  // A version can lead to a path no earlier one did, whose own history then counts too.
  for (let known = 0; known < paths.size;) {
    known = paths.size
    // oxlint-disable-next-line no-await-in-loop -- each round's paths come from the one before
    const commits = (await run(...log, ...paths)).split('\n').filter(Boolean)
    const unseen = commits.filter((commit) => !visits.has(commit))
    // oxlint-disable-next-line no-await-in-loop -- as above
    await inSequence(unseen, async (commit) => {
      const visited = await visit(checkout, commit, exec)
      visits.set(commit, visited)
      for (const path of visited.outside) paths.add(path)
    })
  }
  return [...visits.values()]
}

/**
 * Reads every version of a fixture its repo has committed, on any branch, with what its links lead
 * to as each commit holds it.
 *
 * @param fixture - The fixture.
 * @param exec - Runs git.
 * @returns The versions.
 * @throws EvalsError `command-failed` when the fixture's folder is in no git repo.
 */
export async function committedVersions(fixture: Fixture, exec: Exec): Promise<History> {
  const where = ['rev-parse', '--show-toplevel', '--show-prefix']
  const [top = '', prefix = ''] = (await git(exec, ['-C', fixture.dir, ...where])).split('\n')
  const work = await realpath(await mkdtemp(join(tmpdir(), 'evals-history-')))
  const root = join(work, 'tree')
  const index = { GIT_INDEX_FILE: join(work, 'index') }
  const env = Object.fromEntries(Object.entries({ ...Bun.env, ...index }))
  const run: Checkout['run'] = (...args) =>
    git(exec, ['-C', top, `--work-tree=${root}`, '--literal-pathspecs', ...args], { env })
  try {
    await mkdir(root)
    const visits = await visitAll({ root, prefix, run }, exec)
    return {
      versions: visits.flatMap(({ versions }) => versions),
      unreadable: visits.flatMap(({ unreadable }) => unreadable),
    }
  } finally {
    await rm(work, { recursive: true, force: true })
  }
}
