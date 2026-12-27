import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { withCondition } from '../src/build-condition.ts'
import { registrationOf } from '../src/registration.ts'
import { running } from './fake-harness.ts'
import { runGreet } from './greet-run.ts'
import { greetWith, loadGreet } from './harness-fixtures.ts'

const LINE = 'Your final reply is all the owner will read.'

let work = ''

beforeAll(async () => {
  work = await mkdtemp(join(tmpdir(), 'evals-headless-'))
})

afterAll(async () => {
  await rm(work, { recursive: true, force: true })
})

describe('a fixture’s headless line', () => {
  it('is all a built condition’s agent is told, in place of the shared instructions', async () => {
    const fixture = await greetWith(join(work, 'replaced'), { headlessLine: LINE })
    const harness = running('cat "$HOME/.fake/AGENTS.md"')
    const { run } = await withCondition({ condition: 'none', plant: [] }, fixture, (condition) =>
      runGreet(fixture, join(work, 'runs'), { condition, harness }),
    )
    expect(run.transcript.trim()).toBe(LINE)
  })

  it('is registered, an empty one too', async () => {
    const [{ fixture }, ...others] = await Promise.all([
      loadGreet(),
      greetWith(join(work, 'one'), { headlessLine: LINE }),
      greetWith(join(work, 'other'), { headlessLine: 'Ask what you must.' }),
      greetWith(join(work, 'empty'), { headlessLine: '' }),
    ])
    const registrations = [fixture, ...others].map((each) => registrationOf(each))
    expect(new Set(registrations).size).toBe(registrations.length)
  })
})
