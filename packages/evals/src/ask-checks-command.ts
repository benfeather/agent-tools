import { type AskContext, askCheck } from './asked-check.ts'
import type { Exec } from './exec.ts'
import { claude } from './harnesses/claude.ts'
import { inSequence } from './in-sequence.ts'
import { loadFixture } from './load-fixture.ts'

/**
 * Asks a fixture's asked checks about a worktree no run left, as `skill-evals ask-checks` does, so
 * a prepared outcome can be tested as a Claude run's is. A check of the reply is left out, since a
 * worktree holds none.
 *
 * @param fixtureDir - The fixture folder.
 * @param worktree - The worktree to ask about.
 * @param context - Commands, clock, parent environment and who answers asked checks.
 * @returns Each asked check's result, in the fixture's order, as a JSON array.
 * @throws EvalsError `bad-fixture` when the folder isn't a valid fixture, and as `askCheck` does.
 */
export async function askChecksCommand(
  fixtureDir: string,
  worktree: string,
  context: AskContext & { readonly exec: Exec },
): Promise<string> {
  const { checks } = await loadFixture(fixtureDir, context.exec)
  const asked = checks.filter((check) => 'of' in check)
  const run = { cwd: worktree, reply: null, harness: claude.name, labels: [] }
  return JSON.stringify(await inSequence(asked, (check) => askCheck(check, run, context)))
}
