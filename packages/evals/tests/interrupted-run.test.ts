import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { forecast } from '../src/forecast.ts'
import { interruptible } from '../src/interrupt.ts'
import { readRunsSoFar } from '../src/read-runs.ts'
import { running } from './fake-harness.ts'
import { greetContext, runGreet } from './greet-run.ts'
import { loadGreet } from './harness-fixtures.ts'

let work = ''

beforeEach(async () => {
  work = await mkdtemp(join(tmpdir(), 'evals-interrupted-'))
})

afterEach(async () => {
  await rm(work, { recursive: true, force: true })
})

describe('a run a signal cuts off', () => {
  it('is recorded at an unknown cost, and stands in no cohort', async () => {
    const { fixture } = await loadGreet()
    const script = 'echo "# half done" >> greet.sh; kill -TERM "$1"; sleep 30'
    const harness = {
      ...running(script, [String(process.pid)]),
      // A CLI may have reported what it had spent before the call that was cut off.
      parseTranscript: () => ({ ...running('').parseTranscript('', ''), costUsd: 0.5 }),
    }
    await expect(
      interruptible((stop) => runGreet(fixture, work, { harness }, { ...greetContext, stop })),
    ).rejects.toMatchObject({ reason: 'interrupted' })
    const dir = join(work, fixture.name)
    const { runs, interrupted } = await readRunsSoFar(dir)
    expect(runs).toHaveLength(0)
    expect(interrupted[0]).toMatchObject({ record: { costUsd: null }, checks: [] })
    expect(await forecast(dir, { runs: 1, judgements: 0 })).toMatch(/1 recorded.*nobody knows/u)
  })
})
