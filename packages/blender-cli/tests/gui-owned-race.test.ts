import type * as Runtime from '@agent-tools/engine-runtime'
import { alive, processIdentity } from '@agent-tools/engine-runtime'
import { expect, it, vi } from 'vitest'

import { own, ownedOn } from '../src/gui-owned.ts'
import { freePort, scratch, ownedRecord } from './fake.ts'

// The process table is the machine's: the race happens as it is read.
vi.mock('@agent-tools/engine-runtime', async (original) => {
  const actual = await original<typeof Runtime>()
  return { ...actual, alive: vi.fn<typeof actual.alive>(actual.alive) }
})

it("keeps a start's record that another gui call wrote while a dead one's was read", async () => {
  const env = { XDG_CACHE_HOME: scratch() }
  const port = await freePort()
  const parent = process.ppid
  const newer = {
    ...ownedRecord(port, process.pid),
    supervisor: parent,
    supervisorIdentity: processIdentity(parent),
  }
  own(env, ownedRecord(port, process.pid))
  vi.mocked(alive).mockImplementationOnce(() => {
    own(env, newer)
    return false
  })
  expect(ownedOn(env, port)).toBeNull()
  expect(ownedOn(env, port)).toEqual(newer)
})
