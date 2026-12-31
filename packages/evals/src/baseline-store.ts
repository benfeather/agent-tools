import { createHash } from 'node:crypto'
import { cp, mkdir, rename, stat } from 'node:fs/promises'
import { join } from 'node:path'

import { digestFiles } from './check-files.ts'
import type { RunRequest } from './describe-run.ts'
import { EvalsError } from './evals-error.ts'
import type { Exec } from './exec.ts'
import type { StoredRun } from './read-runs.ts'
import { registrationOf } from './registration.ts'

/** What decides whether a run made for one cohort can stand in another. */
export type BaselineKind = Pick<RunRequest, 'fixture' | 'condition' | 'harness' | 'tier' | 'effort'>

/**
 * Finds the folder of a store that holds one kind of baseline run: those of the same fixture,
 * registration, commit, prompt, thread, cap and stub tools, under the same condition, by the same
 * harness, model and effort. Any difference in those is another folder, so no cohort borrows a run
 * it wouldn't have made itself.
 *
 * @param store - The store's folder.
 * @param kind - The runs wanted.
 * @param exec - Runs git, to leave out the files it ignores among the stub tools.
 * @returns The folder, a runs folder of its own, which may not exist yet.
 * @throws EvalsError `bad-condition` for a condition with skills of no known revision, whose text
 *   could change unseen.
 */
export async function baselineDir(store: string, kind: BaselineKind, exec: Exec): Promise<string> {
  const { fixture, condition, harness, tier, effort } = kind
  const { name, skills, revisions, instructions, words } = condition
  if (skills.length > 0 && Object.keys(revisions).length === 0) {
    throw new EvalsError(
      'bad-condition',
      `${name} holds skills of no known revision, so its runs can't be shared: leave out --baselines`,
    )
  }
  const key = {
    registration: registrationOf(fixture),
    commit: fixture.commit,
    prompt: fixture.prompt,
    thread: fixture.thread,
    maxCalls: fixture.maxCalls,
    bin: fixture.bin === undefined ? {} : await digestFiles(fixture.bin, exec),
    condition: { name, skills, revisions, instructions, words },
    harness: harness.name,
    model: harness.models[tier],
    effort,
  }
  const digest = createHash('sha256').update(JSON.stringify(key)).digest('hex')
  return join(store, `${fixture.name}-${digest.slice(0, 16)}`)
}

/**
 * Copies runs into a cohort's folder, checks and all, less those it already holds.
 *
 * @param runs - The runs.
 * @param dir - The cohort's folder of the fixture's runs.
 */
export async function borrowRuns(runs: readonly StoredRun[], dir: string): Promise<void> {
  await mkdir(dir, { recursive: true })
  await Promise.all(
    runs.map(async (run) => {
      const held = await stat(join(dir, run.id)).catch(() => undefined)
      if (held !== undefined) return
      // Copied beside the folder first, so a copy cut short is never read as a run.
      const partial = `${dir}.${run.id}.partial`
      await cp(run.dir, partial, { recursive: true })
      await rename(partial, join(dir, run.id))
    }),
  )
}
