import { EvalsError } from './evals-error.ts'
import type { StoredRun } from './read-runs.ts'

/**
 * Tells whether a run failed with nothing to show for it: its agent exited non-zero and its diff
 * is empty. A usage limit does this at an agent's start, and the folder left behind looks whole. One
 * stopped at its fixture's cap did not fail, though its CLI says so. One withheld for holding its
 * credential did, however its agent ended.
 *
 * @param run - The run.
 * @returns True when it did. A run that failed after changing something is its agent's own work.
 */
export function failedEmpty(run: StoredRun): boolean {
  const { exitCode, cap, withheld } = run.record
  if (withheld !== undefined) return true
  return cap?.stopped !== true && exitCode !== 0 && run.diff.trim() === ''
}

/**
 * Refuses to grade a folder of runs that holds one that failed with nothing to show.
 *
 * @param runs - A fixture's runs.
 * @param dir - Their folder.
 * @throws EvalsError `failed-run` naming each such run, and what to do about it.
 */
export function assertNoneFailedEmpty(runs: readonly StoredRun[], dir: string): void {
  const failed = runs.filter((run) => failedEmpty(run))
  if (failed.length === 0) return
  const named = failed.map(({ id, record: { exitCode, withheld } }) =>
    withheld === undefined
      ? `${id} (exit ${exitCode})`
      : `${id} (withheld, since ${withheld.join(' and ')} held its credential)`,
  )
  throw new EvalsError(
    'failed-run',
    `these runs failed and left nothing to grade, as when a usage limit stops an agent at its start: ${named.join(', ')}. ` +
      `Move each folder out of ${dir}, make the run again, then grade`,
  )
}
