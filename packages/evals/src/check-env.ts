import { copyFile, mkdir } from 'node:fs/promises'
import { join, resolve } from 'node:path'

import { keptVars } from './build-sandbox.ts'
import { EVALS_VARS } from './evals-vars.ts'
import type { Fixture } from './load-fixture.ts'
import { passOver } from './pass-over.ts'
import type { ReplayContext } from './replay.ts'
import { RUN_FILES } from './run-record.ts'

/**
 * Passes on the parent's whole environment.
 *
 * @param parentEnv - The parent environment.
 * @returns Its variables that are set.
 */
function inheritedEnv(parentEnv: ReplayContext['parentEnv']): Record<string, string> {
  return Object.fromEntries(
    Object.entries(parentEnv).filter((entry): entry is [string, string] => entry[1] !== undefined),
  )
}

/**
 * Gives a case's checks what an agent's environment is built from: the parent's tools and locale,
 * none of its credentials, and an empty HOME.
 *
 * @param parentEnv - The parent environment.
 * @param work - A folder for the HOME.
 * @returns The variables.
 */
async function plainEnv(
  parentEnv: ReplayContext['parentEnv'],
  work: string,
): Promise<Record<string, string>> {
  const home = join(work, 'home')
  await mkdir(home)
  return { ...keptVars(parentEnv, []), HOME: home }
}

/**
 * Copies a run's diff into a folder whose path doesn't say which condition it was. The rest of the
 * run folder stays out: its records name the condition, and its transcript and stderr differ by
 * harness, where a case's checks read the account instead.
 *
 * @param dir - The run folder.
 * @param work - Where the copy goes.
 * @returns The copy.
 */
async function unnamedRun(dir: string, work: string): Promise<string> {
  const copy = join(work, 'run')
  await mkdir(copy)
  await copyFile(join(dir, RUN_FILES.diff), join(copy, RUN_FILES.diff)).catch((error: unknown) => {
    passOver(error, 'ENOENT')
  })
  return copy
}

/**
 * Builds what a fixture's checks inherit, and where they find the run. A case, whose keep rule says
 * who decides, shows them neither the parent's credentials nor anything that names the condition or
 * differs by harness.
 *
 * @param fixture - The fixture.
 * @param dir - The run folder.
 * @param from - The parent environment, and a folder for what is made for the checks alone.
 * @returns The variables, `EVALS_RUN` among them.
 */
export async function checkEnv(
  fixture: Pick<Fixture, 'keep'>,
  dir: string,
  from: Pick<ReplayContext, 'parentEnv'> & { readonly work: string },
): Promise<Record<string, string>> {
  const { parentEnv, work } = from
  if (fixture.keep.by === undefined) {
    return { ...inheritedEnv(parentEnv), [EVALS_VARS.run]: resolve(dir) }
  }
  return { ...(await plainEnv(parentEnv, work)), [EVALS_VARS.run]: await unnamedRun(dir, work) }
}
