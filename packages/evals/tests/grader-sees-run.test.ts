import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { gradeFixture } from '../src/grade-fixture.ts'
import { type Fixture, loadFixture } from '../src/load-fixture.ts'
import { registrationOf } from '../src/registration.ts'
import { fakeGradingContext, inProcessExec } from './fake-grader.ts'
import { writeFakeRuns } from './fake-runs.ts'
import { GREET_FIX, greetWith, TASKS } from './harness-fixtures.ts'

const GREET = join(TASKS, 'synthetic-greet')

const context = fakeGradingContext(undefined, undefined, inProcessExec)

let work = ''

beforeAll(async () => {
  work = await mkdtemp(join(tmpdir(), 'evals-sees-run-'))
})

afterAll(async () => {
  await rm(work, { recursive: true, force: true })
})

/** A run that names its skill in its reply. */
const TIDY = {
  skill: 'ours:tidy-shell',
  reply: 'Greets by name. The style is what tidy-shell asks.',
}

/**
 * Grades a run of a skill, whose transcript holds a reply naming it, against one of no skill.
 *
 * @param fixture - The fixture.
 * @param name - The runs' folder, under the test's work folder.
 * @param run - The skill, the reply and the harness of its run.
 * @returns Each judgement's input.
 */
async function inputsOf(
  fixture: Fixture,
  name: string,
  run: { readonly harness?: string; readonly skill: string; readonly reply: string } = TIDY,
): Promise<string[]> {
  const { harness = 'fake', skill, reply } = run
  const transcript = JSON.stringify({ type: 'result', result: reply })
  const runsDir = join(work, name, 'runs')
  await writeFakeRuns(runsDir, fixture, [
    { condition: 'none', harness, diff: GREET_FIX },
    { condition: 'mine', harness, skills: [skill], diff: GREET_FIX, transcript },
  ])
  const { scorecard } = await gradeFixture(fixture, runsDir, context)
  return scorecard.cohorts.flatMap(({ judgements }) => judgements.map(({ input }) => input))
}

describe('a fixture whose grader sees the runs', () => {
  it('shows it each run’s reply, blinded', async () => {
    const inputs = await inputsOf(
      await greetWith(join(work, 'opted-in'), { graderSeesRun: true }, inProcessExec),
      'opted-in',
    )
    expect(inputs.length).toBeGreaterThan(0)
    for (const input of inputs) {
      expect(input).toContain('Greets by name.\n')
      expect(input).not.toContain('tidy-shell')
    }
  })

  it('blinds a skill a Grok run names in Grok’s own spelling', async () => {
    const inputs = await inputsOf(
      await greetWith(join(work, 'on-grok'), { graderSeesRun: true }, inProcessExec),
      'on-grok',
      { harness: 'grok', skill: 'ours:verify', reply: 'Greets by name. I ran /ours-verify.' },
    )
    expect(inputs.length).toBeGreaterThan(0)
    for (const input of inputs) {
      expect(input).toContain('Greets by name.')
      expect(input).not.toContain('ours-verify')
    }
  })

  it('is registered apart from one whose grader does not', async () => {
    const [asShipped, off, on] = await Promise.all([
      loadFixture(GREET, inProcessExec),
      greetWith(join(work, 'off'), { graderSeesRun: false }, inProcessExec),
      greetWith(join(work, 'on'), { graderSeesRun: true }, inProcessExec),
    ])
    expect(registrationOf(off)).toBe(registrationOf(asShipped))
    expect(registrationOf(on)).not.toBe(registrationOf(asShipped))
  })
})

describe('a fixture that doesn’t say its grader sees the runs', () => {
  it('keeps the registration its recorded runs were made under', async () => {
    const fixed =
      '{"rubric":"Be right.","keep":{"baseline":"none","margin":0.25},"checks":[],"checkFiles":{}}'
    const fixture: Fixture = {
      ...(await loadFixture(GREET, inProcessExec)),
      rubric: 'Be right.',
      keep: { baseline: 'none', margin: 0.25 },
      checks: [],
      checkFiles: {},
    }
    expect(registrationOf(fixture)).toBe(new Bun.CryptoHasher('sha256').update(fixed).digest('hex'))
  })

  it('shows it the diffs alone', async () => {
    const inputs = await inputsOf(await loadFixture(GREET, inProcessExec), 'as-shipped')
    expect(inputs.length).toBeGreaterThan(0)
    for (const input of inputs) expect(input).not.toContain('Greets by name')
  })
})
