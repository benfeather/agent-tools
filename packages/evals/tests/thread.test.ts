import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { readThread } from '../src/thread.ts'

let dir = ''

beforeAll(async () => {
  dir = await mkdtemp(join(tmpdir(), 'evals-thread-'))
})

afterAll(async () => {
  await rm(dir, { recursive: true, force: true })
})

describe('readThread', () => {
  it('gives none for a fixture without one', async () => {
    await expect(readThread(dir)).resolves.toBeUndefined()
  })

  it.each([
    ['opens with the agent', [{ assistant: 'Hi.' }, { assistant: 'Shall I?' }]],
    ['leaves the user to speak twice', [{ user: 'One.' }, { user: 'Two.' }]],
  ])('refuses a thread that %s', async (_, thread) => {
    await writeFile(join(dir, 'thread.json'), JSON.stringify(thread))
    await expect(readThread(dir)).rejects.toThrow(/the user|the agent/u)
  })
})
