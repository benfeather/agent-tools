import { chmod, mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { buildSandbox } from '../src/build-sandbox.ts'
import { digestStaged, fingerprintOf } from '../src/fingerprint.ts'
import { loadCondition } from '../src/load-condition.ts'
import { fakeHarness } from './fake-harness.ts'
import { loadGreet } from './harness-fixtures.ts'

let work = ''

beforeEach(async () => {
  work = await mkdtemp(join(tmpdir(), 'evals-fingerprint-'))
  await Promise.all([
    mkdir(join(work, 'mine/skills/greeting'), { recursive: true }),
    mkdir(join(work, 'bin')),
  ])
  await writeFile(join(work, 'mine/skills/greeting/SKILL.md'), 'Greet them warmly.\n')
  await writeFile(join(work, 'real-gh'), 'echo one\n', { mode: 0o755 })
  await symlink(join(work, 'real-gh'), join(work, 'bin/gh'))
})

afterEach(async () => {
  await rm(work, { recursive: true, force: true })
})

/**
 * Fingerprints a run of the condition and stub tools as they stand.
 *
 * @param cli - The harness CLI's version.
 * @returns The fingerprint.
 */
async function current(cli = '1.0'): Promise<string> {
  const { fixture } = await loadGreet()
  const condition = await loadCondition(join(work, 'mine'))
  const { skillsDir, skills } = condition
  const staged = await digestStaged({ skillsDir, skills, bin: join(work, 'bin') })
  const request = { fixture, condition, harness: fakeHarness, tier: 'fast', effort: 'low' } as const
  return fingerprintOf(request, { staged, cli })
}

describe('fingerprintOf', () => {
  it.each([
    [
      'an edit to a skill that keeps its word count',
      () => writeFile(join(work, 'mine/skills/greeting/SKILL.md'), 'Greet them coldly.\n'),
    ],
    ['a stub tool that can no longer be run', () => chmod(join(work, 'real-gh'), 0o644)],
    [
      'an edit to what a linked stub tool points at',
      () => writeFile(join(work, 'real-gh'), 'echo two\n'),
    ],
  ])('changes with %s', async (_, edit) => {
    const before = await current()
    expect(await current()).toBe(before)
    await edit()
    expect(await current()).not.toBe(before)
  })

  it('changes with the harness CLI’s version', async () => {
    expect(await current('1.1')).not.toBe(await current('1.0'))
  })
})

describe('buildSandbox', () => {
  it('stages the files its condition and stub tools hold, links followed and modes kept', async () => {
    const condition = await loadCondition(join(work, 'mine'))
    const { skillsDir, skills } = condition
    const bin = join(work, 'bin')
    const { staged } = await buildSandbox({
      shell: { bin, vars: {} },
      condition,
      harness: fakeHarness,
      dir: join(work, 'sandbox'),
      parentEnv: { PATH: Bun.env['PATH'], SHELL: Bun.which('sh') ?? '', FAKE_TOKEN: 'token' },
    })
    expect(staged).toEqual(await digestStaged({ skillsDir, skills, bin }))
    expect(Object.keys(staged)).toEqual(['skills/greeting/SKILL.md', 'bin/gh'])
  })
})
