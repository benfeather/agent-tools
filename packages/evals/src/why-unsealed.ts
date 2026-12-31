import { mkdir, mkdtemp, realpath, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import type { Harness } from './harness.ts'
import type { RunContext } from './run-agent.ts'
import { RUN_WORK_PREFIX } from './run-record.ts'

/**
 * Says whether runs on this machine are sealed, without running an agent.
 *
 * @param harness - The harness.
 * @param context - Commands, parent environment and seal.
 * @returns Why they aren't, or null when they are.
 */
export async function whyUnsealed(
  harness: Harness,
  context: Pick<RunContext, 'exec' | 'parentEnv' | 'seal'>,
): Promise<string | null> {
  const [program] = harness.command({ prompt: '', model: '', effort: 'low' })
  const env = Object.fromEntries(
    Object.entries(context.parentEnv).flatMap(([name, value]) =>
      value === undefined ? [] : [[name, value] as const],
    ),
  )
  const work = await realpath(await mkdtemp(join(tmpdir(), RUN_WORK_PREFIX)))
  try {
    const [cwd, tmpDir] = [join(work, 'repo'), join(work, 'tmp')]
    await Promise.all([mkdir(cwd), mkdir(tmpDir)])
    const sealing = await context.seal({ folders: [cwd], tmpDir, env, program, exec: context.exec })
    return 'refusal' in sealing ? sealing.refusal : null
  } finally {
    await rm(work, { recursive: true, force: true })
  }
}
