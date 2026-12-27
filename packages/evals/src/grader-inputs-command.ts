import { join } from 'node:path'

import { crossPairInputs } from './cohort-pairs.ts'
import type { Exec } from './exec.ts'
import { labelsOf } from './grade-fixture.ts'
import { loadFixture } from './load-fixture.ts'
import { readRuns } from './read-runs.ts'

/**
 * Builds the grader's whole input for every cross-condition pair of a fixture's recorded runs, as
 * `skill-evals grader-inputs` does, so what a grader sees can be audited before it is paid.
 *
 * @param fixtureDir - The fixture folder.
 * @param runsDir - Where run folders go, one subfolder per fixture.
 * @param exec - Runs commands.
 * @returns A JSON line per pair, `{a, b, input}`, `a` and `b` being run folders' names.
 * @throws EvalsError `bad-fixture` when the folder isn't a valid fixture, and as `readRuns` does.
 */
export async function graderInputsCommand(
  fixtureDir: string,
  runsDir: string,
  exec: Exec,
): Promise<string> {
  const fixture = await loadFixture(fixtureDir, exec)
  const runs = await readRuns(join(runsDir, fixture.name))
  const pairs = await crossPairInputs(runs, { fixture, labels: labelsOf(runs), orders: 'one' })
  return pairs.map((pair) => `${JSON.stringify(pair)}\n`).join('')
}
