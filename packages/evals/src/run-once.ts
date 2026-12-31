import type { RunRequest } from './describe-run.ts'
import { EvalsError } from './evals-error.ts'
import { interruptible } from './interrupt.ts'
import { type RecordedContext, runFixture } from './run-fixture.ts'

/** What making a run for a cohort reaches. */
export interface RunReach {
  readonly context: RecordedContext
  /** Told how each run ended, a line at a time. */
  readonly notify: (line: string) => void
}

/**
 * Makes one of a cohort's runs and says how it ended, refusing to go on from one that failed.
 *
 * @param request - What to run.
 * @param reach - What making it reaches.
 * @throws EvalsError `bad-run` when its agent failed or was cut off, as on a usage limit, so that no
 *   more is spent, `interrupted` when a signal cut it off, and as `runFixture` does.
 */
export async function runOnce(request: RunRequest, reach: RunReach): Promise<void> {
  const { context, notify } = reach
  const { dir, run, ending } = await interruptible((stop) =>
    runFixture(request, { ...context, stop }),
  )
  notify(`${dir}: ${ending.text}`)
  if (run.record.sealRefusal !== null) notify(`not sealed: ${run.record.sealRefusal}`)
  if (!ending.ok) {
    throw new EvalsError(
      'bad-run',
      `${dir} ended ${ending.text}, exit ${run.record.exitCode}, so no more runs were made: delete it if the harness failed rather than the agent, then run the command again`,
    )
  }
}
