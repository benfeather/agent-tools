import { mkdir, mkdtemp, readdir, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'

import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { gradeFixture } from '../src/grade-fixture.ts'
import { readRuns } from '../src/read-runs.ts'
import { recheckCommand } from '../src/recheck-command.ts'
import { recheck } from '../src/recheck.ts'
import { asksForVerdict, fakeGrader, fakeGradingContext, prefer } from './fake-grader.ts'
import { GREETS, type KeptFixture, misreadingFixture, MISREADS, READS } from './kept-fixture.ts'

let work = ''

/**
 * Grading that counts the verdicts it asks for.
 *
 * @returns The context, and the count so far.
 */
function countingContext(): {
  context: ReturnType<typeof fakeGradingContext>
  asked: () => number
} {
  let asked = 0
  const grader = fakeGrader((prompt) => {
    if (asksForVerdict(prompt)) asked += 1
    return prefer(prompt)
  })
  return { context: fakeGradingContext(() => grader), asked: () => asked }
}

const { context } = countingContext()

/**
 * Reads each run's standing results.
 *
 * @param kept - The fixture.
 * @returns Whether the check passes, by run, and how many passes of the checks are on record.
 */
async function standing(kept: KeptFixture): Promise<{ passes: number; passed: boolean[] }[]> {
  const runs = await readRuns(join(kept.runsDir, 'synthetic-greet'))
  return runs.map(({ checks }) => ({
    passes: checks.length,
    passed: (checks.at(-1)?.results ?? []).map(({ passed }) => passed),
  }))
}

/**
 * Moves the fixture's check script out of its folder, leaving links that lead to it, and makes its
 * runs under a version whose commit changed only the script.
 *
 * @param kept - The fixture.
 * @param script - Where the script goes, relative to the fixture.
 * @param links - Each link's target, by its path relative to the fixture.
 */
async function shareScript(
  kept: KeptFixture,
  script: string,
  links: Readonly<Record<string, string>>,
): Promise<void> {
  const { dir } = await kept.read()
  await rm(join(dir, 'checks/greets.sh'))
  const paths = [script, ...Object.keys(links)].map((path) => dirname(join(dir, path)))
  await Promise.all(paths.map((path) => mkdir(path, { recursive: true })))
  await Promise.all(Object.entries(links).map(([path, to]) => symlink(to, join(dir, path))))
  await kept.edit(script, 'exit 1\n')
  // Its own text, since the version before the move would otherwise have the same digest.
  await kept.edit(script, `# Shared.\n${MISREADS}`)
  await kept.rerun(await kept.read())
}

beforeAll(async () => {
  work = await mkdtemp(join(tmpdir(), 'evals-recheck-'))
})

afterAll(async () => {
  await rm(work, { recursive: true, force: true })
})

describe('recheck', () => {
  it('amends runs made before a check was fixed, which then grade on the judgements they have', async () => {
    const kept = await misreadingFixture(work, 'fixed')
    const grading = countingContext()
    const before = await gradeFixture(await kept.read(), kept.runsDir, grading.context)
    const asked = grading.asked()
    expect(asked).toBeGreaterThan(0)
    const was = before.scorecard.registration

    await kept.edit('checks/greets.sh', READS)
    const fixed = await kept.read()
    await expect(gradeFixture(fixed, kept.runsDir, context)).rejects.toMatchObject({
      reason: 'not-registered',
    })
    await recheck(fixed, kept.runsDir, context)
    expect(await standing(kept)).toEqual([
      { passes: 2, passed: [true] },
      { passes: 2, passed: [true] },
    ])

    const { scorecard, report } = await gradeFixture(fixed, kept.runsDir, grading.context)
    expect(grading.asked()).toBe(asked)
    expect(scorecard.cohorts[0]?.judgements).toEqual(before.scorecard.cohorts[0]?.judgements)
    expect(scorecard.rechecks).toMatchObject([
      {
        amendment: { from: was, checks: [], files: ['greets.sh'] },
        runs: [expect.any(String), expect.any(String)],
        changed: [
          { check: GREETS, passed: true },
          { check: GREETS, passed: true },
        ],
      },
    ])
    expect(report).toContain('checks/greets.sh')
    expect(report).toContain(was.slice(0, 12))
  })

  it.each([
    ['a linked script', '../shared/greets.sh', { 'checks/greets.sh': '../../shared/greets.sh' }],
    [
      'a link inside a linked folder',
      '../parts/reads.sh',
      {
        'checks/greets.sh': 'lib/greets.sh',
        'checks/lib': '../../shared',
        '../shared/greets.sh': '../parts/reads.sh',
      },
    ],
  ])('amends runs after a fix outside the fixture, to %s', async (name, script, links) => {
    const kept = await misreadingFixture(work, name.replaceAll(' ', '-'))
    await shareScript(kept, script, links)
    await kept.edit(script, READS)
    const { rechecks } = await recheck(await kept.read(), kept.runsDir, context)
    expect(rechecks[0]?.amendment?.files).toContain('greets.sh')
    expect((await standing(kept)).map(({ passed }) => passed)).toEqual([[true], [true]])
  })

  it('refuses a link out of the repository, which git can’t hold, and says so', async () => {
    const kept = await misreadingFixture(work, 'leaves')
    const script = join(work, 'elsewhere.sh')
    await writeFile(script, MISREADS)
    const { dir } = await kept.read()
    await rm(join(dir, 'checks/greets.sh'))
    await symlink(script, join(dir, 'checks/greets.sh'))
    await kept.edit('rubric.md', 'Judge by clarity.\n')
    await kept.rerun(await kept.read())
    await writeFile(script, READS)
    await expect(recheck(await kept.read(), kept.runsDir, context)).rejects.toMatchObject({
      reason: 'not-registered',
      message: expect.stringContaining('synthetic-greet/checks/greets.sh links to'),
    })
  })

  it('names the checks whose command changed, were added or were dropped', async () => {
    const kept = await misreadingFixture(work, 'renamed')
    const { repo, commit, keep, checks } = await kept.read()
    const text = JSON.stringify({
      repo,
      commit,
      keep,
      checks: [...checks.map(({ name }) => ({ name, run: 'true' })), { name: 'new', run: 'true' }],
    })
    await kept.edit('fixture.json', text)
    const { rechecks } = await recheck(await kept.read(), kept.runsDir, context)
    expect(rechecks[0]?.amendment?.checks).toEqual([GREETS, 'new'])
    expect(rechecks[0]?.unrecorded).toBe(2)
  })

  it('amends a run again after a fix that was never committed', async () => {
    const kept = await misreadingFixture(work, 'twice')
    await kept.edit('checks/greets.sh', 'exit 1\n', false)
    await recheck(await kept.read(), kept.runsDir, context)
    await kept.edit('checks/greets.sh', READS)
    await recheck(await kept.read(), kept.runsDir, context)
    expect(await standing(kept)).toEqual([
      { passes: 2, passed: [true] },
      { passes: 2, passed: [true] },
    ])
  })

  it.each([
    ['its rubric changed with a check', 'rubric.md', 'Judge by length.\n'],
    ['its keep rule changed with a check', 'fixture.json', undefined],
  ])('refuses when %s, and records nothing', async (name, file, text) => {
    const kept = await misreadingFixture(work, name.replaceAll(' ', '-'))
    const { repo, commit, keep, checks } = await kept.read()
    const eased = JSON.stringify({ repo, commit, checks, keep: { ...keep, margin: 0.01 } })
    await kept.edit('checks/greets.sh', READS)
    await kept.edit(file, text ?? eased)
    await expect(recheck(await kept.read(), kept.runsDir, context)).rejects.toMatchObject({
      reason: 'not-registered',
    })
    expect((await standing(kept)).map(({ passes }) => passes)).toEqual([0, 0])
  })

  it('refuses runs made under a version git never held', async () => {
    const kept = await misreadingFixture(work, 'uncommitted')
    await kept.edit('checks/greets.sh', 'exit 1\n', false)
    await kept.rerun(await kept.read())
    await kept.edit('checks/greets.sh', READS)
    await expect(recheck(await kept.read(), kept.runsDir, context)).rejects.toMatchObject({
      reason: 'not-registered',
    })
  })

  it('amends runs recorded before the prompt was registered, and a scorecard says so', async () => {
    const kept = await misreadingFixture(work, 'promptless')
    const fixture = await kept.read()
    await kept.rerun(fixture, true)
    await expect(gradeFixture(fixture, kept.runsDir, context)).rejects.toMatchObject({
      reason: 'not-registered',
      message: expect.stringContaining('recheck'),
    })
    await recheck(fixture, kept.runsDir, context)
    const { scorecard } = await gradeFixture(fixture, kept.runsDir, context)
    expect(scorecard.rechecks).toMatchObject([
      { amendment: { checks: [], files: [], promptUnrecorded: true }, unrecorded: 2 },
    ])
  })

  it('refuses such runs when the prompt has changed in git, whichever they ran', async () => {
    const kept = await misreadingFixture(work, 'reprompted')
    await kept.rerun(await kept.read(), true)
    await kept.edit('prompt.md', 'Greet nobody.\n')
    await expect(recheck(await kept.read(), kept.runsDir, context)).rejects.toMatchObject({
      reason: 'not-registered',
    })
    expect((await standing(kept)).map(({ passes }) => passes)).toEqual([0, 0])
  })

  it('replays unchanged checks on every run, keeps what they found before, and a scorecard says so', async () => {
    const kept = await misreadingFixture(work, 'replayed')
    const fixture = await kept.read()
    const flips = {
      name: 'passes the second time',
      run: 'test -e "$EVALS_RUN/seen" || ! touch "$EVALS_RUN/seen"',
    }
    const flaky = { ...fixture, checks: [flips] }
    await kept.rerun(flaky)
    await gradeFixture(flaky, kept.runsDir, context)
    await recheck(flaky, kept.runsDir, context)
    expect(await standing(kept)).toEqual([
      { passes: 2, passed: [true] },
      { passes: 2, passed: [true] },
    ])
    const { scorecard, report } = await gradeFixture(flaky, kept.runsDir, context)
    expect(scorecard.rechecks).toMatchObject([
      { amendment: null, changed: [{ check: flips.name }, { check: flips.name }] },
    ])
    expect(report).toContain(flips.name)
  })

  it('sets aside the scorecards and pools made from the results it replaces', async () => {
    const kept = await misreadingFixture(work, 'set-aside')
    const fixture = await kept.read()
    await gradeFixture(fixture, kept.runsDir, context)
    await writeFile(join(kept.runsDir, 'pool-mine-vs-none.md'), 'a verdict')
    const report = await recheckCommand(fixture.dir, kept.runsDir, context)
    const files = await readdir(join(kept.runsDir, 'synthetic-greet'))
    expect(files.filter((file) => file.startsWith('scorecard'))).toEqual([])
    const aside = files.filter((file) => file.startsWith('superseded'))
    expect(aside.length).toBeGreaterThan(0)
    const pools = (await readdir(kept.runsDir)).filter((file) => file.includes('pool-'))
    expect(pools).toEqual([expect.stringMatching(/^superseded-/u)])
    for (const file of [...aside, ...pools]) expect(report).toContain(file)
  })
})
