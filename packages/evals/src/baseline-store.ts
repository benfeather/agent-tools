import { createHash } from 'node:crypto'
import { cp, mkdir, rename, stat } from 'node:fs/promises'
import { join } from 'node:path'

import type { Fixture } from './load-fixture.ts'
import type { CaseSide } from './proof-runs.ts'
import type { StoredRun } from './read-runs.ts'
import { registrationOf } from './registration.ts'

/**
 * Fingerprints which cases are in a pool, in any order, each with all that its registration fixes.
 *
 * @param cases - The cases.
 * @returns A SHA-256 hex digest.
 */
export function poolDigest(cases: readonly Fixture[]): string {
  const members = cases.map((each) => `${each.name} ${registrationOf(each)}`).toSorted()
  return createHash('sha256').update(members.join('\n')).digest('hex')
}

/**
 * Finds the folder of a store that holds one side's runs of a case: those with its fingerprint,
 * made for a proof of the same cases. Any difference is another folder, so no proof borrows a run it
 * wouldn't have made itself, nor one whose result could have picked its cases.
 *
 * @param store - The store's folder.
 * @param side - The side.
 * @param pool - The digest of the proof's cases.
 * @returns The folder, a runs folder of its own, which may not exist yet.
 */
export function baselineDir(store: string, side: CaseSide, pool: string): string {
  const { fixture, condition, fingerprint } = side
  const key = JSON.stringify([pool, condition.name, fingerprint])
  const digest = createHash('sha256').update(key).digest('hex')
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
