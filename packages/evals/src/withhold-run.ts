import { EvalsError } from './evals-error.ts'
import { type Run, RUN_FILES, toJson } from './run-record.ts'
import type { HoldsSecret } from './secrets.ts'

/**
 * Keeps a run's credential out of its folder. The agent can read the credential, so anything it
 * left may hold it, and a run folder is kept, copied and shown to graders.
 *
 * @param run - The run.
 * @param holdsSecret - The test for its credentials.
 * @param elsewhere - What else was found to hold one, such as a file the run's folder leaves out.
 * @returns The run, or when anything held a credential, a failed one with nothing the agent left
 *   and `withheld` naming each place.
 * @throws EvalsError `secret-found` when even that would hold one, so that nothing is written.
 */
export function withheldIfSecret(
  run: Run,
  holdsSecret: HoldsSecret,
  elsewhere: readonly string[],
): Run {
  const texts = [
    [RUN_FILES.record, toJson(run.record)],
    [RUN_FILES.activation, toJson(run.activation)],
    [RUN_FILES.transcript, run.transcript],
    [RUN_FILES.stderr, run.stderr],
    [RUN_FILES.diff, run.diff],
  ] as const
  const files = texts.filter(([, text]) => holdsSecret(text)).map(([file]) => file)
  const withheld = [...files, ...elsewhere]
  if (withheld.length === 0) return run
  const record = {
    ...run.record,
    completed: false,
    visibleSkills: null,
    mcpServers: null,
    withheld,
  }
  if (holdsSecret(toJson(record))) {
    throw new EvalsError('secret-found', 'the run’s own record would hold its credential')
  }
  return { record, activation: [], transcript: '', stderr: '', diff: '' }
}
