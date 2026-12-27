import { describe, expect, it } from 'vitest'

import { spawnExec } from '../src/exec.ts'

describe('spawnExec', () => {
  it('names a program that is not installed', async () => {
    await expect(spawnExec(['no-such-program'])).rejects.toMatchObject({
      reason: 'missing-program',
      message: expect.stringContaining('no-such-program'),
    })
  })
})
