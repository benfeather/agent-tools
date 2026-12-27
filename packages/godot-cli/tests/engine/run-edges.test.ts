// An engine run's command line through the runner, its text and its verdict, at their edges.
import { expect, it } from 'vitest'

import { engineErrorLines, requireEngineRun } from '../../src/engine/run-verdict.ts'

it('a run without a log fails naming no log, and one full of errors says it shows only the first', () => {
  const result = { command: ['godot'], exitCode: 1, output: '', timedOut: false, log: null }
  const run = { result, allowErrors: false, note: '' }
  expect(() => {
    requireEngineRun({ ...run, text: '', logged: [] })
  }).toThrow(expect.objectContaining({ code: 'PROCESS_FAILED', message: 'Godot exited 1.' }))
  const text = Array.from({ length: 20 }, (_, i) => `ERROR: broken ${i}`).join('\n')
  expect(() => {
    requireEngineRun({ ...run, text, logged: engineErrorLines(text, []) })
  }).toThrow(/logged at least 12 errors/u)
})
