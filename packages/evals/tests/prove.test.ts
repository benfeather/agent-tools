import { cp, mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import type { Harness } from '../src/harness.ts'
import { proveCommand, type ProveFlags } from '../src/prove-command.ts'
import { EMPTY_TRANSCRIPT } from '../src/transcript.ts'
import { fakeHarness } from './fake-harness.ts'
import { greetContext, steppedClock } from './greet-run.ts'
import { CONDITIONS, greetWith } from './harness-fixtures.ts'

const STYLE = join(CONDITIONS, 'greeting-style')

let work = ''
let clock = steppedClock()

beforeEach(async () => {
  work = await mkdtemp(join(tmpdir(), 'evals-prove-'))
  clock = steppedClock()
})

afterEach(async () => {
  await rm(work, { recursive: true, force: true })
})

/**
 * A harness whose agent changes the greeting only where a shell test holds, after noting its run in
 * the work folder's `made` file, so the test can read how many there were.
 *
 * @param test - The test, which may read `$made`, the runs so far, this one included.
 * @returns The harness.
 */
function changingWhen(test: string): Harness {
  const script = `
    echo run >> "$1"
    made=$(wc -l < "$1")
    if ${test}; then echo "# changed" >> greet.sh; fi`
  return {
    ...fakeHarness,
    command: () => ['sh', '-c', script, 'agent', join(work, 'made')],
    parseTranscript: () => ({ ...EMPTY_TRANSCRIPT, completed: true, costUsd: 0.25 }),
  }
}

/** An agent the skill makes change the greeting, every time. */
const HAS_SKILL = '[ -d "$HOME/.agents/skills" ] && [ -n "$(ls "$HOME/.agents/skills")" ]'

/**
 * Writes a case its checks decide: whether the agent changed anything.
 *
 * @param name - The case's name.
 * @param fields - What else its `fixture.json` says.
 * @returns Its folder.
 */
async function caseOf(name: string, fields: object = {}): Promise<string> {
  const { dir } = await greetWith(join(work, 'cases', name), {
    checks: [{ name: 'changed it', run: 'test -s "$EVALS_RUN/diff.patch"' }],
    keep: { baseline: 'none', margin: 0.25, by: 'checks' },
    ...fields,
  })
  return dir
}

/**
 * Proves the greeting style against no skills on one case, whose agent is a script.
 *
 * @param dir - The case.
 * @param harness - The agent's harness.
 * @param flags - Flags besides those.
 * @returns The report, the lines notified and the number of runs made so far.
 */
async function proving(
  dir: string,
  harness: Harness,
  flags: Partial<ProveFlags> = {},
): Promise<{ readonly report: string; readonly lines: readonly string[]; readonly made: number }> {
  const lines: string[] = []
  const { report } = await proveCommand(
    { cases: dir, condition: STYLE, runs: join(work, 'runs'), plant: [], lean: false, ...flags },
    {
      context: { ...greetContext, now: clock },
      harnessNamed: () => harness,
      notify: (line) => {
        lines.push(line)
      },
    },
  )
  const text = await Bun.file(join(work, 'made')).text()
  return { report, lines, made: text.trim().split('\n').length }
}

describe('proveCommand', () => {
  it('makes two runs a condition, says first what is to come, and makes none again', async () => {
    const dir = await caseOf('one')
    const first = await proving(dir, changingWhen(HAS_SKILL))
    expect(first.made).toBe(4)
    expect(first.lines[0]).toMatch(/4 runs.*at most 6 runs/u)
    expect(first.report).toContain('changed it (2 of 2 against 0 of 2)')
    expect((await proving(dir, changingWhen(HAS_SKILL))).made).toBe(4)
  })

  it('makes a third run of the condition whose two disagree, and of no other', async () => {
    // Runs 1 and 2 are the baseline's; of the condition's, 3 changes it and 4 doesn't.
    const { made, report } = await proving(await caseOf('one'), changingWhen('[ "$made" -eq 3 ]'))
    expect(made).toBe(5)
    expect(report).toContain('changed it (1 of 3 against 0 of 2)')
  })

  it('borrows the baseline runs another cohort made, and only for the same case', async () => {
    const baselines = join(work, 'baselines')
    const harness = changingWhen(HAS_SKILL)
    const dir = await caseOf('one')
    await proving(dir, harness, { baselines })
    const other = join(work, 'other-style')
    await cp(STYLE, other, { recursive: true })
    const shared = { baselines, condition: other, runs: join(work, 'other-runs') }
    const second = await proving(dir, harness, shared)
    expect(second.made).toBe(6)
    expect(second.report).toContain('changed it (2 of 2 against 0 of 2)')
    const changed = await caseOf('two', { headlessLine: 'Work alone.' })
    const third = await proving(changed, harness, { ...shared, runs: join(work, 'third-runs') })
    expect(third.made).toBe(10)
  })

  it('refuses to mix two versions of a condition, before it pays for a run', async () => {
    const dir = await caseOf('one')
    const harness = changingWhen(HAS_SKILL)
    const { made } = await proving(dir, harness)
    const edited = join(work, 'edited', 'greeting-style')
    await cp(STYLE, edited, { recursive: true })
    await Bun.write(join(edited, 'AGENTS.md'), 'Greet twice.\n')
    await expect(proving(dir, harness, { condition: edited })).rejects.toMatchObject({
      reason: 'bad-condition',
    })
    expect((await proving(dir, harness)).made).toBe(made)
  })

  it('refuses a case that doesn’t say who decides', async () => {
    const dir = await caseOf('silent', { keep: { baseline: 'none', margin: 0.25 } })
    await expect(proving(dir, changingWhen(HAS_SKILL))).rejects.toMatchObject({
      reason: 'bad-fixture',
    })
  })
})
