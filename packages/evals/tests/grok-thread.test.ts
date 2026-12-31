import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import type { Harness } from '../src/harness.ts'
import { grok } from '../src/harnesses/grok.ts'
import { loadFixture } from '../src/load-fixture.ts'
import { greetContext, runGreet } from './greet-run.ts'
import { greetWith } from './harness-fixtures.ts'

let work = ''

beforeEach(async () => {
  work = await mkdtemp(join(tmpdir(), 'evals-grok-thread-'))
})

afterEach(async () => {
  await rm(work, { recursive: true, force: true })
})

describe('a decision case with a thread, on grok', () => {
  it('is refused, saying what Grok’s own import of a session would lose', async () => {
    const { dir } = await greetWith(work, {})
    const thread = [{ user: 'Greet by name.' }, { assistant: 'Shall I?' }]
    await writeFile(join(dir, 'thread.json'), JSON.stringify(thread))
    const fixture = await loadFixture(dir, greetContext.exec)
    const harness: Harness = { ...grok, command: () => ['bun'] }
    const parentEnv = { ...greetContext.parentEnv, XAI_API_KEY: 'none' }
    const run = runGreet(fixture, join(work, 'runs'), { harness }, { ...greetContext, parentEnv })
    await expect(run).rejects.toMatchObject({
      reason: 'no-replay',
      message: expect.stringMatching(/grok.*skills/u) as unknown,
    })
  })
})
