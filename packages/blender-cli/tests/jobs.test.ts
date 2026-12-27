import { writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { Job, listJobs } from '@agent-tools/engine-runtime'
import { describe, expect, it } from 'vitest'

import { checkout } from '../src/checkout.ts'
import { jobStatus, pruneJobs, startJob, stopJob, waitJob } from '../src/jobs.ts'
import { fakeBlender, scratch, session, waitLimitMs } from './fake.ts'

describe('a job', () => {
  it('a failing run settles failed', async () => {
    const s = session(fakeBlender())
    const ws = checkout(s.cwd)
    const started = await startJob(s, ws, {
      argv: ['run', 'fail.py'],
      cwd: s.cwd,
      timeoutS: undefined,
    })
    expect(await waitJob(s, ws, started.jobId, waitLimitMs / 1000)).toMatchObject({
      state: 'failed',
      result: { error: { code: 'BLENDER_FAILED' } },
    })
  })

  it('job cancel stops a running job through its worker, which settles it', async () => {
    const s = session(fakeBlender())
    const ws = checkout(s.cwd)
    const { jobId } = await startJob(s, ws, { argv: ['run', 'slow.py'], cwd: s.cwd })
    await expect
      .poll(() => jobStatus(ws, jobId))
      .toMatchObject({
        state: 'running',
      })
    const stopped = await stopJob(ws, jobId)
    expect(stopped).toMatchObject({
      id: jobId,
      state: expect.not.stringMatching(/running|queued/u),
    })
  })
})

describe('a job that never starts', () => {
  it('fails JOB_NOT_STARTED with the exit of a worker that exits first', async () => {
    const s = session(fakeBlender())
    const quits = join(scratch(), 'quits.ts')
    writeFileSync(quits, 'process.exit(7)\n')
    const env = { ...s.env, BUN_OPTIONS: `--preload ${quits}` }
    await expect(
      startJob({ ...s, env }, checkout(s.cwd), { argv: ['run', 'job.py'], cwd: s.cwd }),
    ).rejects.toMatchObject({ code: 'JOB_NOT_STARTED', message: /exited 7/u })
  })
})

describe("a checkout's jobs", () => {
  it('keep the newest settled ones as a new one starts, and every running one', () => {
    const s = session(fakeBlender())
    const ws = checkout(s.cwd)
    const running = new Job(ws, 'blender-cli run', {})
    const settled = Array.from({ length: 40 }, () => {
      const job = new Job(ws, 'blender-cli run', {})
      job.finish('passed', null)
      return job.record.id
    })
    try {
      pruneJobs(ws, listJobs(ws))
      const kept = new Set(listJobs(ws).map((job) => job.id))
      expect(kept.has(running.record.id)).toBe(true)
      expect(kept.has(settled.at(-1) ?? '')).toBe(true)
      expect(kept.has(settled[0] ?? '')).toBe(false)
    } finally {
      running.finish('passed', null)
    }
  })
})

describe('a running job', () => {
  it('reads as waiting while it waits its turn, and a wait past the timeout says what for', async () => {
    const s = session(fakeBlender())
    const ws = checkout(s.cwd)
    const job = new Job(ws, 'blender-cli run', {})
    const done = job.waitFor(1, 'gpu')
    try {
      expect(jobStatus(ws, job.record.id)).toMatchObject({
        id: job.record.id,
        state: 'running',
        waiting: expect.stringMatching(/GPU lease/u),
        result: null,
      })
      await expect(waitJob(s, ws, job.record.id, 0)).rejects.toMatchObject({
        code: 'JOB_WAIT_TIMEOUT',
        message: /GPU lease/u,
        retryable: true,
      })
      done()
      await expect(waitJob(s, ws, job.record.id, 0)).rejects.toMatchObject({
        code: 'JOB_WAIT_TIMEOUT',
        message: expect.not.stringMatching(/waiting/u),
      })
    } finally {
      job.finish('passed', null)
    }
  })
})
