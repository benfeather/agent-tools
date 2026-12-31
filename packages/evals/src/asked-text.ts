import { glob, readFile } from 'node:fs/promises'
import { join } from 'node:path'

import { blindReply } from './account-text.ts'
import { standInsFor } from './commit-ids.ts'
import type { AskedCheck } from './load-fixture.ts'
import { scrub } from './scrub.ts'

/** What a check asks about: a run's worktree and final reply, and the harness that made it. */
export interface AskedRun {
  readonly cwd: string
  /** Null when it ended without one. */
  readonly reply: string | null
  readonly harness: string
  /** Everything that names the run, to strip from the text as a judgement does. */
  readonly labels: readonly string[]
}

/**
 * Reads the text a check asks about, blinded as a judgement's input is.
 *
 * @param check - The check.
 * @param run - The run.
 * @returns The reply, or the files' text in the order of their names; blank when the run left none.
 */
export async function askedText(check: AskedCheck, run: AskedRun): Promise<string> {
  if ('ofReply' in check) return blindReply(run.reply ?? '', run.labels)
  const { of: pattern } = check
  const { cwd, labels } = run
  const files = await Array.fromAsync(glob(pattern, { cwd }))
  const texts = await Promise.all(files.toSorted().map((file) => readFile(join(cwd, file), 'utf8')))
  const text = texts.join('\n\n')
  return scrub(text, labels, standInsFor([text]))
}
