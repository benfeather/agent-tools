import { runFixture } from '../src/run-fixture.ts'
import { fakeGradingContext } from './fake-grader.ts'
import { fakeHarness } from './fake-harness.ts'
import { idleHost, loadGreet, noSeal } from './harness-fixtures.ts'

/** A context for making runs and grading them, with the fake agent and grader. */
export const greetContext = { ...fakeGradingContext(), seal: noSeal, host: idleHost }

/**
 * A clock a second later each time it is read, so no two runs share a folder.
 *
 * @returns The clock.
 */
export function steppedClock(): () => Date {
  let seconds = 0
  return () => {
    seconds += 1
    return new Date(Date.UTC(2026, 11, 7, 0, 0, seconds))
  }
}

/**
 * Runs a copy of the greet fixture once with the fake agent, which does the task.
 *
 * @param fixture - The copy.
 * @param runsDir - Where run folders go.
 * @param changes - What differs from a full run by the fake harness.
 * @param context - What the run reaches.
 * @returns The run, as `runFixture` gives it.
 */
export async function runGreet(
  fixture: Parameters<typeof runFixture>[0]['fixture'],
  runsDir: string,
  changes: Partial<Parameters<typeof runFixture>[0]> = {},
  context: Parameters<typeof runFixture>[1] = greetContext,
): ReturnType<typeof runFixture> {
  const { condition } = await loadGreet()
  return runFixture(
    {
      fixture,
      condition,
      harness: fakeHarness,
      tier: 'standard',
      effort: 'medium',
      runsDir,
      ...changes,
    },
    context,
  )
}
