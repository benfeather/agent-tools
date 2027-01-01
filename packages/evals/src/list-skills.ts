import type { Exec } from './exec.ts'
import type { Harness } from './harness.ts'
import { assertSawCondition } from './load-condition.ts'
import type { AgentSession } from './start-agent.ts'

/** How long a harness's skills listing may run. */
const LISTING_TIMEOUT_MS = 60 * 1000

/**
 * Lists the skills the harness will load where the agent will run, with the agent's environment
 * less its credential variables, so the listing can't call a model.
 *
 * @param harness - The harness.
 * @param cwd - The agent's folder.
 * @param env - The agent's environment.
 * @param exec - Runs the listing.
 * @returns The skills it lists, or null when the harness has no listing.
 * @throws EvalsError `command-failed` when the listing names none.
 */
async function listSkills(
  harness: Harness,
  cwd: string,
  env: Readonly<Record<string, string>>,
  exec: Exec,
): Promise<readonly string[] | null> {
  const listing = harness.skillsListing
  if (listing === undefined) return null
  const uncredentialed = Object.fromEntries(
    Object.entries(env).filter(([name]) => !harness.credentialVars.includes(name)),
  )
  const result = await exec(listing.command, {
    cwd,
    env: uncredentialed,
    timeoutMs: LISTING_TIMEOUT_MS,
  })
  return listing.parse(result)
}

/**
 * Lists the skills a session's harness will load, when the session asks for that, and refuses it
 * unless they are its condition's.
 *
 * @param session - The session.
 * @param env - The agent's environment.
 * @param exec - Runs the listing.
 * @returns The skills, or null when nobody asked or the harness can't say.
 * @throws EvalsError `command-failed` when the listing names none, and `stray-skills` or
 *   `missing-skills` when it isn't the condition's.
 */
export async function skillsToLoad(
  session: AgentSession,
  env: Readonly<Record<string, string>>,
  exec: Exec,
): Promise<readonly string[] | null> {
  if (!session.listSkillsFirst) return null
  const listed = await listSkills(session.harness, session.cwd, env, exec)
  assertSawCondition(session.condition, listed)
  return listed
}
