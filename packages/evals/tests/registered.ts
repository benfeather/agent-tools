import { readdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

import { z } from 'zod'

import { recordChecksAgain } from '../src/check-record.ts'
import { gradePool, type PoolGrading } from '../src/grade-pool.ts'
import type { Fixture } from '../src/load-fixture.ts'
import { poolDigest, registerProof } from '../src/proof-registration.ts'
import { readRunsSoFar } from '../src/read-runs.ts'
import { registrationOf } from '../src/registration.ts'
import { RUN_FILES } from '../src/run-record.ts'

const PROOF = z.looseObject({ cases: z.array(z.looseObject({ name: z.string() })) })

/**
 * Registers fake runs' proof of `mine` against `none`, as `prove` does before the first run, and
 * marks the runs already written as made for it.
 *
 * @param runsDir - Where run folders go.
 * @param cases - The proof's cases.
 */
export async function registerFake(runsDir: string, cases: readonly Fixture[]): Promise<void> {
  const proof = {
    condition: 'mine',
    baseline: 'none',
    harness: 'fake',
    model: 'fake-standard',
    effort: 'medium',
    registeredAt: '2026-12-07T00:00:00.000Z',
    cases: cases.map((each) => ({
      name: each.name,
      registration: registrationOf(each),
      condition: 'fake',
      baseline: 'fake',
    })),
  }
  await registerProof(runsDir, proof, { condition: [], baseline: [] })
  const pool = poolDigest(proof.cases)
  const found = await Promise.all(cases.map(({ name }) => readRunsSoFar(join(runsDir, name))))
  await Promise.all(
    found
      .flatMap(({ runs }) => runs)
      .map(async ({ dir }) => {
        const file = join(dir, RUN_FILES.record)
        const record: unknown = JSON.parse(await readFile(file, 'utf8'))
        await writeFile(file, JSON.stringify(Object.assign({}, record, { pool })))
      }),
  )
}

/**
 * Registers fake runs' proof of `mine` against `none`, then pools them.
 *
 * @param cases - The proof's cases.
 * @param grading - Where the runs are, and the context.
 * @returns The pool and its report.
 */
export async function poolRegistered(
  cases: readonly Fixture[],
  grading: PoolGrading,
): ReturnType<typeof gradePool> {
  await registerFake(grading.runsDir, cases)
  return gradePool(cases, ['mine', 'none'], grading)
}

/**
 * Cuts a case from the one proof registered in a folder, as someone hiding a loss would.
 *
 * @param runsDir - Where run folders go.
 * @param name - The case's name.
 */
export async function cutCase(runsDir: string, name: string): Promise<void> {
  const file = (await readdir(runsDir)).find((each) => each.startsWith('proof-')) ?? ''
  const proof = PROOF.parse(JSON.parse(await readFile(join(runsDir, file), 'utf8')))
  const cases = proof.cases.filter((each) => each.name !== name)
  await writeFile(join(runsDir, file), JSON.stringify({ ...proof, cases }))
}

/**
 * Gives cases an easier check and records it passing on each of their runs, as `recheck` would.
 *
 * @param runsDir - Where run folders go.
 * @param cases - The cases.
 * @returns The cases, with the check.
 */
export function eased(runsDir: string, cases: readonly Fixture[]): Promise<Fixture[]> {
  return Promise.all(
    cases.map(async (was) => {
      const fixture: Fixture = { ...was, checks: [{ name: 'easier', run: 'true' }] }
      const { runs } = await readRunsSoFar(join(runsDir, was.name))
      const results = [{ name: 'easier', passed: true, exitCode: 0 }]
      const registration = registrationOf(fixture)
      const at = '2026-12-08T00:00:00.000Z'
      const next = { at, registration, amendment: null, results }
      await Promise.all(runs.map(({ dir, checks }) => recordChecksAgain(dir, checks, next)))
      return fixture
    }),
  )
}
