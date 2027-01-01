import { join } from 'node:path'

import { describe, expect, it } from 'vitest'

import { noSeal } from './harness-fixtures.ts'
import { caseOf, changingWhen, HAS_SKILL, inWork, proving, runsMade, useProofs } from './proving.ts'

useProofs()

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

  it('makes no run on a machine that can’t seal it', async () => {
    const dir = await caseOf('one')
    const proof = proving(dir, changingWhen(HAS_SKILL), {}, noSeal)
    await expect(proof).rejects.toMatchObject({ reason: 'not-sealed' })
    expect(await runsMade()).toBe(0)
  })

  it('starts no agent when a later case has a thread its harness can’t carry on', async () => {
    const [fresh, threaded] = [await caseOf('one'), await caseOf('two')]
    const thread = [{ user: 'Greet by name.' }, { assistant: 'Shall I?' }]
    await Bun.write(join(threaded, 'thread.json'), JSON.stringify(thread))
    const proof = proving(`${fresh},${threaded}`, changingWhen(HAS_SKILL))
    await expect(proof).rejects.toMatchObject({ reason: 'no-replay' })
    expect(await runsMade()).toBe(0)
    expect(await Array.fromAsync(new Bun.Glob('runs/**').scan(inWork('.')))).toEqual([])
  })

  it('refuses a case that doesn’t say who decides', async () => {
    const dir = await caseOf('silent', { keep: { baseline: 'none', margin: 0.25 } })
    await expect(proving(dir, changingWhen(HAS_SKILL))).rejects.toMatchObject({
      reason: 'bad-fixture',
    })
  })
})
