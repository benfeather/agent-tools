import { mkdir, symlink } from 'node:fs/promises'
import { delimiter, join } from 'node:path'

/** Every harness's CLI, which a machine such as CI's may lack. */
const CLIS = ['claude', 'codex', 'grok']

/** What running skill-evals needs, wherever it is installed. */
const NEEDED = ['bun', 'git', 'sh']

/**
 * Makes a `PATH` as on a machine with no harness's CLI.
 *
 * @param dir - A missing folder, for links to what else is needed.
 * @returns The `PATH`.
 */
export async function pathWithoutClis(dir: string): Promise<string> {
  await mkdir(dir)
  await Promise.all(
    NEEDED.map(async (name) => {
      const found = Bun.which(name)
      if (found !== null) await symlink(found, join(dir, name))
    }),
  )
  const others = (Bun.env['PATH'] ?? '')
    .split(delimiter)
    .filter((each) => CLIS.every((cli) => Bun.which(cli, { PATH: each }) === null))
  return [dir, ...others].join(delimiter)
}
