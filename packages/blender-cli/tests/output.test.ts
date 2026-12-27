import { describe, expect, it } from 'vitest'

import { renderResult } from '../src/output.ts'

const run = {
  operation: 'sheet',
  script: '/sheet.py',
  args: [],
  exitCode: 0,
  seconds: 12.5,
  timedOut: false,
  peakMemoryGB: 0.9,
  gpu: { lease: true, used: true },
  slotWaitMs: 0,
  log: '/l.log',
  output: 'PASS\n',
}
const ok = (data: unknown) => ({
  version: 1 as const,
  ok: true,
  operation: 'x',
  jobId: null,
  data,
  error: null,
})

const failed = (code: string, details: unknown) => ({
  ...ok(null),
  ok: false,
  error: { code, message: 'It failed.', details, retryable: false },
})

describe('text output', () => {
  it("a failed run keeps its output, and its claim's note reads before the error (#213)", () => {
    const note = 'Its claim was capped to the whole budget, so it ran alone.'
    const text = renderResult(failed('CHECK_FAILED', { ...run, exitCode: 1, note }))
    expect(text.stdout).toBe(run.output)
    const lines = text.stderr.split('\n')
    expect(lines).toContain(note)
    expect(lines.at(-1)).toMatch(/^error CHECK_FAILED: /u)
  })

  it('a settled job reads as its run, then its state', () => {
    const job = { id: 'J', operation: 'blender-cli sheet', state: 'passed', result: ok(run) }
    const text = renderResult(ok(job))
    expect(text.stdout).toBe(run.output)
    expect(text.stderr.split('\n').at(-1)).toMatch(/^job J .*passed$/u)
  })

  it('a failure without a run prints its details as JSON after the error', () => {
    const { stderr } = renderResult(failed('LOW_MEMORY', { free: 1 }))
    expect(stderr).toMatch(/^error LOW_MEMORY: /u)
    expect(JSON.parse(stderr.slice(stderr.indexOf('\n') + 1))).toEqual({ free: 1 })
  })
})
