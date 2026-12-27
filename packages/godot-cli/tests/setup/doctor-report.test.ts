// What doctor reports of a checkout's hooks and of a job running unqueued, and that it changes nothing.
import { git } from '@agent-tools/engine-runtime'
import { expect, it } from 'vitest'

import { runDoctor } from '../support/doctor-run.ts'
import { useFixtures } from '../support/fixtures.ts'

const setup = useFixtures()

it('read-only doctor creates no job or source changes', async () => {
  const f = setup()
  const result = await runDoctor(f.ws.root)
  expect(result.ok).toBe(true)
  expect(result.jobId).toBeNull()
  expect(git(f.ws.root, ['status', '--porcelain'])).toBe('')
})
