import { createHash } from 'node:crypto'
import { readdir, readFile, stat } from 'node:fs/promises'
import { join } from 'node:path'

/** Each file's permissions and SHA-256 hex digest, by its path. */
export type TreeDigest = Readonly<Record<string, string>>

/**
 * Digests a file.
 *
 * @param file - Its path.
 * @returns The SHA-256 of what it holds, in hex.
 */
export async function digestFile(file: string): Promise<string> {
  return createHash('sha256')
    .update(await readFile(file))
    .digest('hex')
}

/**
 * Digests every file under a folder with its permissions, following links as staging a sandbox does.
 *
 * @param dir - The folder.
 * @param prefix - What its files' paths start with.
 * @returns The files' digests, in path order.
 */
export async function digestTree(
  dir: string,
  prefix: string,
): Promise<[path: string, digest: string][]> {
  const names = (await readdir(dir)).toSorted()
  const digests = await Promise.all(
    names.map(async (name): Promise<[string, string][]> => {
      const [from, path] = [join(dir, name), `${prefix}/${name}`]
      const found = await stat(from)
      if (found.isDirectory()) return digestTree(from, path)
      return [[path, `${(found.mode & 0o777).toString(8)} ${await digestFile(from)}`]]
    }),
  )
  return digests.flat()
}
