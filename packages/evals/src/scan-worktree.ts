import { createReadStream, type Dirent } from 'node:fs'
import { access, chmod, readdir, readlink, stat } from 'node:fs/promises'
import { join } from 'node:path'

import type { HoldsSecret } from './secrets.ts'

/**
 * How much of a file's last part is read again with its next, so that a credential lying across
 * both is found: more than any is long, as the numbers of its bytes too.
 */
const OVERLAP_CHARS = 64 * 1024

/** How much of a file is read at a time. */
const PART_BYTES = 1024 * 1024

/**
 * Lets its owner read a file or folder whose agent forbade it, so that it can't hide there.
 *
 * @param path - The file or folder.
 * @param needs - The permissions reading it takes, as its owner's `chmod` bits.
 */
async function unlock(path: string, needs: number): Promise<void> {
  const readable = await access(path, needs >> 6).then(
    () => true,
    () => false,
  )
  if (!readable) await chmod(path, (await stat(path)).mode | needs)
}

/**
 * Tells whether a file holds a credential, reading it in parts so that its size doesn't matter.
 *
 * @param path - The file.
 * @param holdsSecret - The test for the credentials.
 * @returns True when it does.
 */
async function fileHolds(path: string, holdsSecret: HoldsSecret): Promise<boolean> {
  await unlock(path, 0o400)
  let text = ''
  const parts: AsyncIterable<string> = createReadStream(path, {
    encoding: 'utf8',
    highWaterMark: PART_BYTES,
  })
  for await (const part of parts) {
    text = text.slice(-OVERLAP_CHARS) + part
    if (holdsSecret(text)) return true
  }
  return false
}

/**
 * Tells whether an entry of a folder holds a credential: a file's content, or where a link goes.
 *
 * @param entry - The entry; a folder, pipe or socket holds nothing itself.
 * @param path - Where it is.
 * @param holdsSecret - The test for the credentials.
 * @returns True when it does.
 */
async function entryHolds(entry: Dirent, path: string, holdsSecret: HoldsSecret): Promise<boolean> {
  if (entry.isSymbolicLink()) return holdsSecret(await readlink(path))
  return entry.isFile() && fileHolds(path, holdsSecret)
}

/**
 * Walks a worktree, apart from its repo's own `.git`.
 *
 * @param dir - The worktree.
 * @param folder - The folder of it to walk; all of it by default.
 * @yields Each entry, and its path in the worktree.
 */
async function* entriesIn(
  dir: string,
  folder = '',
): AsyncGenerator<{ readonly entry: Dirent; readonly path: string }> {
  await unlock(join(dir, folder), 0o500)
  for (const entry of await readdir(join(dir, folder), { withFileTypes: true })) {
    const path = join(folder, entry.name)
    yield { entry, path }
    if (entry.isDirectory() && path !== '.git') yield* entriesIn(dir, path)
  }
}

/**
 * Finds a file of a worktree that holds a credential in its content or name, whether or not git
 * tracks or ignores it. A diff can't tell: it leaves ignored files out and encodes binary ones.
 *
 * @param dir - The worktree, as its agent left it.
 * @param holdsSecret - The test for the credentials.
 * @returns The first such file, as `worktree/<path>`, or `worktree` alone when its name holds one;
 *   undefined when there is none.
 */
export async function secretFileIn(
  dir: string,
  holdsSecret: HoldsSecret,
): Promise<string | undefined> {
  for await (const { entry, path } of entriesIn(dir)) {
    if (holdsSecret(path)) return 'worktree'
    if (await entryHolds(entry, join(dir, path), holdsSecret)) return `worktree/${path}`
  }
  return undefined
}
