import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { gradeFixture } from '../src/grade-fixture.ts'
import type { Harness } from '../src/harness.ts'
import { type Fixture, loadFixture } from '../src/load-fixture.ts'
import { running, takingTurns } from './fake-harness.ts'
import { greetContext, runGreet } from './greet-run.ts'
import { greetWith } from './harness-fixtures.ts'

let work = ''

beforeEach(async () => {
  work = await mkdtemp(join(tmpdir(), 'evals-case-'))
})

afterEach(async () => {
  await rm(work, { recursive: true, force: true })
})

const THREAD = [
  { user: 'Greet by name.' },
  { ran: 'cat greet.sh', output: 'echo hi' },
  { assistant: 'Shall I?' },
]

/**
 * Writes a decision case: the greet task, two model calls at most, after a thread.
 *
 * @param fields - What else its `fixture.json` says.
 * @returns The fixture.
 */
async function decisionCase(fields: object = {}): Promise<Fixture> {
  const { dir } = await greetWith(work, { maxCalls: 2, ...fields })
  await writeFile(join(dir, 'thread.json'), JSON.stringify(THREAD))
  return loadFixture(dir, greetContext.exec)
}

/** A harness whose agent says in its transcript the thread it finds in its HOME. */
const readsThread: Harness = {
  ...running('cat "$HOME/thread"; echo; echo "$@"'),
  turnLimit: { flag: '--turns', reached: () => false },
  replay: {
    files: (thread) => ({ thread: JSON.stringify(thread) }),
    args: ['--carry-on'],
  },
}

describe('a decision case', () => {
  it('gives the agent its thread and its cap', async () => {
    const { run } = await runGreet(await decisionCase(), join(work, 'runs'), {
      harness: readsThread,
    })
    expect(run.transcript).toBe(`${JSON.stringify(THREAD)}\n--turns 2 --carry-on\n`)
  })

  it('never starts an agent whose installed CLI has no hook to hold it to its cap', async () => {
    const started = join(work, 'started')
    const supported = { command: ['echo', 'an older CLI'], shows: '--hooks' } as const
    const tokens = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 }
    const harness: Harness = {
      ...readsThread,
      ...running('touch "$1"', [started]),
      turnLimit: {
        log: 'log',
        progress: () => ({ calls: 1, callsAgain: false, tokens }),
        gate: () => ({ files: {}, args: [], program: 'sh', supported }),
        cut: (stdout) => stdout,
      },
    }
    const run = runGreet(await decisionCase(), join(work, 'runs'), { harness })
    await expect(run).rejects.toMatchObject({ reason: 'no-turn-limit' })
    expect(await Bun.file(started).exists()).toBe(false)
  })

  it('shows its checks neither the parent’s credentials, the condition nor the harness’s own files', async () => {
    const hides = 'test -z "$FAKE_TOKEN" && test -s "$EVALS_RUN/diff.patch"'
    const unnamed = 'case "$EVALS_RUN" in *greeting*) exit 1;; esac'
    const fixture = await decisionCase({
      checks: [
        { name: 'no credential', run: hides },
        { name: 'no condition', run: unnamed },
        { name: 'the diff alone', run: 'test "$(ls -A "$EVALS_RUN")" = diff.patch' },
      ],
      keep: { baseline: 'none', margin: 0.25, by: 'checks' },
    })
    const context = {
      ...greetContext,
      parentEnv: { ...greetContext.parentEnv, FAKE_TOKEN: 'secret' },
    }
    const runsDir = join(work, 'runs')
    await runGreet(
      fixture,
      runsDir,
      { harness: { ...readsThread, ...running('echo "# changed" >> greet.sh') } },
      context,
    )
    const { scorecard } = await gradeFixture(fixture, runsDir, context)
    expect(scorecard.cohorts[0]?.conditions[0]?.checkPassRate).toBe(1)
  })

  it('counts a run its cap stopped, though it changed nothing and its CLI failed', async () => {
    const fixture = await decisionCase({
      checks: [{ name: 'has its clone', run: 'test -e greet.sh' }],
      keep: { baseline: 'none', margin: 0.25, by: 'checks' },
    })
    const harness: Harness = { ...takingTurns(5), replay: { files: () => ({}), args: [] } }
    const runsDir = join(work, 'runs')
    const { run, ending } = await runGreet(fixture, runsDir, { harness })
    expect(run.record).toMatchObject({ exitCode: 1, cap: { maxCalls: 2, stopped: true } })
    expect(ending.ok).toBe(true)
    const { scorecard } = await gradeFixture(fixture, runsDir, greetContext)
    expect(scorecard.cohorts[0]?.conditions[0]).toMatchObject({ runs: 1, checkPassRate: 1 })
  })

  it('refuses a harness that can’t carry on a thread, before its agent starts', async () => {
    await expect(
      runGreet(await decisionCase(), join(work, 'runs'), { harness: takingTurns(1) }),
    ).rejects.toMatchObject({ reason: 'no-replay' })
  })

  it('shows a check what the agent said and ran, whichever harness made the run', async () => {
    const said = { type: 'item.completed', item: { type: 'agent_message', text: 'All done' } }
    const ran = {
      type: 'item.completed',
      item: { type: 'command_execution', command: 'sh greet.sh', exit_code: 0 },
    }
    const harness = running(`echo '${JSON.stringify(ran)}'; echo '${JSON.stringify(said)}'`)
    const fixture = await greetWith(work, {
      checks: ['All done', 'sh greet.sh', 'git push'].map((text) => ({
        name: text,
        run: `grep -q '${text}' "$EVALS_ACCOUNT"`,
      })),
    })
    const { dir } = await runGreet(fixture, join(work, 'runs'), { harness })
    const passes: unknown = await Bun.file(join(dir, 'checks.json')).json()
    expect(passes).toMatchObject([
      { results: [{ passed: true }, { passed: true }, { passed: false }] },
    ])
  })
})
