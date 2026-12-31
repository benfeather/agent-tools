import { rm } from 'node:fs/promises'

import { describe, expect, it } from 'vitest'

import { noSeal } from './harness-fixtures.ts'
import {
  caseOf,
  changingWhen,
  copyStyle,
  HAS_SKILL,
  inWork,
  proving,
  runsMade,
  upgradeCli,
  useProofs,
} from './proving.ts'
import { cutCase } from './registered.ts'

useProofs()

describe('the runs a proof counts', () => {
  it('holds a proof to the cases it was registered with', async () => {
    const [one, two] = [await caseOf('one'), await caseOf('two')]
    const harness = changingWhen(HAS_SKILL)
    const { made } = await proving(one, harness)
    await expect(proving(`${one},${two}`, harness)).rejects.toMatchObject({
      reason: 'not-registered',
    })
    const apart = { runs: inWork('both-runs') }
    await proving(`${one},${two}`, harness, apart)
    await expect(proving(two, harness, apart)).rejects.toMatchObject({
      reason: 'not-registered',
    })
    expect(await runsMade()).toBe(made + 8)
  })

  it('refuses cases whose runs were made before the proof was registered', async () => {
    const dir = await caseOf('one')
    const harness = changingWhen(HAS_SKILL)
    await proving(dir, harness)
    await rm(inWork('runs/proof-greeting-style-vs-none-fake-fake-standard-medium.json'))
    await expect(proving(dir, harness)).rejects.toMatchObject({ reason: 'not-registered' })
  })

  it('refuses a baseline run in its own folder that another CLI version made', async () => {
    const dir = await caseOf('one')
    const harness = changingWhen(HAS_SKILL)
    const { made } = await proving(dir, harness)
    // The shared folder holds none yet, so only the proof's own folder can say that they are stale.
    upgradeCli()
    const other = await copyStyle('other-style')
    const flags = { baselines: inWork('baselines'), condition: other }
    await expect(proving(dir, harness, flags)).rejects.toMatchObject({ reason: 'bad-condition' })
    expect(await runsMade()).toBe(made)
  })

  it('refuses to mix two versions of a condition, before it pays for a run', async () => {
    const dir = await caseOf('one')
    const harness = changingWhen(HAS_SKILL)
    const { made } = await proving(dir, harness)
    const edited = await copyStyle('edited/greeting-style', 'Greet twice.\n')
    await expect(proving(dir, harness, { condition: edited })).rejects.toMatchObject({
      reason: 'bad-condition',
    })
    expect((await proving(dir, harness)).made).toBe(made)
  })

  it('borrows the baseline runs another proof of the same cases made, and only the same', async () => {
    const baselines = inWork('baselines')
    const harness = changingWhen(HAS_SKILL)
    const dir = await caseOf('one')
    await proving(dir, harness, { baselines })
    const other = await copyStyle('other-style')
    const shared = { baselines, condition: other, runs: inWork('other-runs') }
    const second = await proving(dir, harness, shared)
    expect(second.made).toBe(6)
    expect(second.report).toContain('changed it (2 of 2 against 0 of 2)')
    const stricter = { keep: { baseline: 'none', margin: 0.3, by: 'checks' } }
    const changed = await caseOf('one', stricter, 'changed-cases')
    const third = await proving(changed, harness, { ...shared, runs: inWork('third-runs') })
    expect(third.made).toBe(10)
    upgradeCli()
    const upgraded = await proving(dir, harness, { ...shared, runs: inWork('fourth-runs') })
    expect(upgraded.made).toBe(14)
  })

  it('refuses the rest of a proof whose losing case was cut from its registration too', async () => {
    const [won, lost] = [await caseOf('won'), await caseOf('lost')]
    const harness = changingWhen(HAS_SKILL)
    const { made } = await proving(`${won},${lost}`, harness)
    await cutCase(inWork('runs'), 'lost')
    await expect(proving(won, harness)).rejects.toMatchObject({ reason: 'not-registered' })
    expect(await runsMade()).toBe(made)
  })

  it('holds a proof to its cases before it has any run', async () => {
    const [one, two] = [await caseOf('one'), await caseOf('two')]
    const harness = changingWhen(HAS_SKILL)
    await expect(proving(`${one},${two}`, harness, {}, noSeal)).rejects.toMatchObject({
      reason: 'not-sealed',
    })
    await expect(proving(two, harness)).rejects.toThrow(/without one/u)
  })
})
