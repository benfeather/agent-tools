import { checkOnce, type Checking } from './check-run.ts'
import { recordOf, type RunRequest, type Session } from './describe-run.ts'
import { assertSawCondition } from './load-condition.ts'
import { type Ending, endingOf, type Run, writeRun } from './run-record.ts'
import { withoutSecret } from './secrets.ts'
import { withheldIfSecret } from './withhold-run.ts'
import { diffSince } from './worktree.ts'

/** What keeping a run reaches: commands, and who answers its checks. */
export type KeepContext = Checking['context']

/** A run folder, what it holds and how its run ended. */
export interface RecordedRun {
  readonly dir: string
  readonly run: Run
  readonly ending: Ending
}

/**
 * Writes a run's folder, and runs the fixture's checks and counts on a full run that left its work.
 *
 * @param request - What was run.
 * @param session - What its session showed.
 * @param context - What the checks reach, and the run's clone.
 * @returns The run folder, what it holds and how the run ended.
 * @throws EvalsError as {@link keepRun} does.
 */
async function writeChecked(
  request: RunRequest,
  session: Session,
  context: KeepContext & { readonly cwd: string },
): Promise<RecordedRun> {
  const { fixture, condition, runsDir, maxTurns } = request
  const { transcript, activation, result, holdsSecret } = session.outcome
  assertSawCondition(condition, transcript.visibleSkills)
  const made: Run = {
    record: recordOf(request, session),
    activation,
    transcript: result.stdout,
    stderr: result.stderr,
    diff: await diffSince(context.cwd, fixture.commit, context.exec),
  }
  const run = withheldIfSecret(made, holdsSecret)
  const { record, diff } = run
  const { registration, interrupted, withheld } = record
  const dir = await writeRun(runsDir, run)
  if (maxTurns === undefined && interrupted !== true && withheld === undefined) {
    const change = { dir, diff, record, activation, checks: [] }
    await checkOnce(fixture, change, { registration, context })
  }
  return { dir, run, ending: endingOf(record) }
}

/**
 * Keeps a run once its agent has ended: its folder, and what the fixture's checks find. Nothing
 * that holds a credential the agent was given is kept or thrown.
 *
 * @param request - What was run.
 * @param session - What its session showed.
 * @param context - What the checks reach, and the run's clone.
 * @returns The run folder, what it holds and how the run ended.
 * @throws EvalsError `stray-skills` or `missing-skills` when the agent saw others than its
 *   condition's, as git and `checkOnce` do, and `secret-found` in place of an error that holds a
 *   credential.
 */
export async function keepRun(
  request: RunRequest,
  session: Session,
  context: KeepContext & { readonly cwd: string },
): Promise<RecordedRun> {
  try {
    return await writeChecked(request, session, context)
  } catch (error) {
    throw withoutSecret(error, session.outcome.holdsSecret)
  }
}
