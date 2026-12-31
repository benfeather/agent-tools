import { gradePool, type PoolGrading } from '../src/grade-pool.ts'
import type { Fixture } from '../src/load-fixture.ts'
import { registerProof } from '../src/proof-registration.ts'
import { registrationOf } from '../src/registration.ts'

/**
 * Registers fake runs' proof of `mine` against `none`, as `prove` does before the first run.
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
