import { isDeepStrictEqual } from 'node:util'

import { EvalsError } from './evals-error.ts'
import type { Condition } from './load-condition.ts'
import type { StoredRun } from './read-runs.ts'

/**
 * Refuses to join recorded runs of a condition that has changed since, though its name hasn't, such
 * as `ours` after a commit: a proof would mix two versions of a skill.
 *
 * @param condition - The condition as it stands.
 * @param runs - The runs recorded under its name.
 * @throws EvalsError `bad-condition` when one was made under another version.
 */
export function assertSameCondition(condition: Condition, runs: readonly StoredRun[]): void {
  const { name, skills, revisions, instructions, words } = condition
  const now = { skills, revisions, instructions, words }
  const other = runs.find(({ record }) => {
    const { skills: had, revisions: from = {}, instructions: told = '', words: count = 0 } = record
    return !isDeepStrictEqual(now, {
      skills: had,
      revisions: from,
      instructions: told,
      words: count,
    })
  })
  if (other !== undefined) {
    throw new EvalsError(
      'bad-condition',
      `${other.dir} is a run of another version of ${name}: prove this one under its own name with --as, or in another runs folder, or build the same version with --commit`,
    )
  }
}
