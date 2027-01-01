import { checkOnce, type Checking } from './check-run.ts'
import { recordOf, type RunRequest, type Session } from './describe-run.ts'
import { assertSawCondition } from './load-condition.ts'
import { type Ending, endingOf, type Run, writeRun, writeRunFiles } from './run-record.ts'
import { secretFileIn } from './scan-worktree.ts'
import { errorHolds } from './secrets.ts'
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

/** What a run is withheld for when an error held its credential. */
const ERROR = 'an error'

/** What a run is withheld for when an error from its checks did. */
const CHECK_ERROR = 'an error from its checks'

/** What a run left, and where it left a credential besides its own files. */
interface Left {
  readonly run: Run
  readonly secretsIn: readonly string[]
}

/**
 * Gathers what a run left.
 *
 * @param request - What was run.
 * @param session - What its session showed.
 * @param context - Commands, and the run's clone.
 * @returns It, with an error that held a credential named in place of what couldn't be gathered.
 * @throws EvalsError as {@link keepRun} does, and any other error that holds no credential.
 */
async function gather(
  request: RunRequest,
  session: Session,
  context: KeepContext & { readonly cwd: string },
): Promise<Left> {
  const { fixture, condition } = request
  const { transcript, activation, result, holdsSecret, secretError } = session.outcome
  const record = recordOf(request, session)
  const failed = {
    run: { record, activation: [], transcript: '', stderr: '', diff: '' },
    secretsIn: [ERROR],
  }
  if (secretError) return failed
  try {
    assertSawCondition(condition, transcript.visibleSkills)
    const file = await secretFileIn(context.cwd, holdsSecret)
    const diff = await diffSince(context.cwd, fixture.commit, context.exec)
    return {
      run: { record, activation, transcript: result.stdout, stderr: result.stderr, diff },
      secretsIn: file === undefined ? [] : [file],
    }
  } catch (error) {
    if (errorHolds(error, holdsSecret)) return failed
    throw error
  }
}

/**
 * Keeps a run once its agent has ended: its folder, and what the fixture's checks and counts find on
 * a full run that left its work. A run that left a credential anywhere, or whose checks fail with an
 * error that holds one, is kept as a failed one, without what it left.
 *
 * @param request - What was run.
 * @param session - What its session showed.
 * @param context - What the checks reach, and the run's clone.
 * @returns The run folder, what it holds and how the run ended.
 * @throws EvalsError `stray-skills` or `missing-skills` when the agent saw others than its
 *   condition's, and as git and, once the run is recorded, `checkOnce` do.
 */
export async function keepRun(
  request: RunRequest,
  session: Session,
  context: KeepContext & { readonly cwd: string },
): Promise<RecordedRun> {
  const { fixture, runsDir, maxTurns } = request
  const left = await gather(request, session, context)
  const { holdsSecret } = session.outcome
  const run = withheldIfSecret(left.run, holdsSecret, left.secretsIn)
  const { record, diff, activation } = run
  const { registration, interrupted, withheld } = record
  const dir = await writeRun(runsDir, run)
  if (maxTurns === undefined && interrupted !== true && withheld === undefined) {
    const change = { dir, diff, record, activation, checks: [] }
    try {
      await checkOnce(fixture, change, { registration, context })
    } catch (error) {
      if (!errorHolds(error, holdsSecret)) throw error
      const emptied = withheldIfSecret(run, holdsSecret, [CHECK_ERROR])
      await writeRunFiles(dir, emptied)
      return { dir, run: emptied, ending: endingOf(emptied.record) }
    }
  }
  return { dir, run, ending: endingOf(record) }
}
