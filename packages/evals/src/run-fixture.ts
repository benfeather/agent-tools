import { mkdtemp, realpath, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { readyCli } from './cli-version.ts'
import type { RunRequest } from './describe-run.ts'
import { type KeepContext, keepRun, type RecordedRun } from './keep-run.ts'
import { AGENT_TIMEOUT_MS, runAgent, type RunContext } from './run-agent.ts'
import { type HostState, RUN_WORK_PREFIX } from './run-record.ts'
import { prepareRunClone } from './worktree.ts'

/** What a recorded run reaches outside itself. */
export type RecordedContext = RunContext &
  KeepContext & {
    /** Says which machine this is and how busy it is now. */
    readonly host: () => HostState
  }

/**
 * Runs a fixture once: clones its repo at the pinned commit into a temporary folder outside
 * any repo, cut loose from the fixture and stripped of the repo's own skills, runs the harness
 * there, sealed off from the rest of the machine where it can be, in a sandbox HOME built from
 * the condition with the fixture's stub tools, writes the run folder, and runs the fixture's
 * checks and counts on the diff of a full run that wasn't interrupted, recording what they found there. The clone and sandbox are deleted
 * afterwards. A run that left its credential in a file is recorded as failed, with that file's name
 * and nothing the agent left.
 *
 * @param request - What to run.
 * @param context - Commands, clock, parent environment, seal and the machine's load.
 * @returns The run folder (`<runsDir>/<fixture>/<startedAt>-<harness>-<condition>`), what it holds and how
 * the run ended.
 * @throws EvalsError when there is no credential (`no-credential`) or no CLI (`not-installed`), git fails, a trigger run's harness has no turn
 * limit (`no-turn-limit`), a run that must be sealed can't be (`not-sealed`), a decision case's can't carry on a thread (`no-replay`), or the harness would load or did load
 * skills its condition doesn't hold (`stray-skills`) or lack one it does (`missing-skills`),
 * checked before the agent starts where the harness can list them and again after; an agent that
 * fails is recorded, not thrown. Checks that can't run throw too, once the run is recorded,
 * unless their error holds the credential: the run is then withheld.
 */
export async function runFixture(
  request: RunRequest,
  context: RecordedContext,
): Promise<RecordedRun> {
  const { fixture, condition, harness, tier, effort, maxTurns, mustSeal } = request
  const startedAt = context.now().toISOString()
  const { load: start, ...host } = context.host()
  const work = await realpath(await mkdtemp(join(tmpdir(), RUN_WORK_PREFIX)))
  try {
    const cwd = join(work, 'repo')
    const strippedSkillDirs = await prepareRunClone(fixture, cwd, context.exec)
    const cli = await readyCli(harness, context)
    const outcome = await runAgent(
      {
        harness,
        condition,
        request: { prompt: fixture.prompt, model: harness.models[tier], effort },
        cwd,
        bin: fixture.bin,
        homeDir: join(work, 'home'),
        timeoutMs: AGENT_TIMEOUT_MS,
        maxTurns: maxTurns ?? fixture.maxCalls,
        thread: fixture.thread,
        listSkillsFirst: true,
        sealing: { seal: context.seal, tmpDir: join(work, 'tmp'), required: mustSeal === true },
      },
      context,
    )
    const machine = { ...host, load: { start, end: context.host().load } }
    return await keepRun(
      request,
      { startedAt, machine, strippedSkillDirs, outcome, cli },
      { ...context, cwd },
    )
  } finally {
    await rm(work, { recursive: true, force: true })
  }
}
