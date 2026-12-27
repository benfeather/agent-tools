// The staged gate's plumbing: its git calls, and its paths turned back to the checkout's.
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { expect, it } from 'vitest'

import { rehomeStagedLogs } from '../../src/verify/rehome-staged-logs.ts'

it("only a job's own log files are rehomed: not its other artifacts, nor a log that is no file", () => {
  const directory = mkdtempSync(join(tmpdir(), 'staged-job-'))
  const logs = join(directory, 'logs')
  mkdirSync(join(logs, 'folder.log'), { recursive: true })
  const write = (path: string) => {
    writeFileSync(path, 'ran in /tree/game\n')
    return path
  }
  const log = write(join(logs, 'run.log'))
  const shot = write(join(logs, 'shot.png'))
  const elsewhere = write(join(directory, 'other.log'))
  const artifacts = [log, shot, elsewhere, join(logs, 'folder.log'), join(logs, 'gone.log')]
  rehomeStagedLogs({ directory, record: { artifacts } }, '/tree', '/root')
  expect(readFileSync(log, 'utf8')).toBe('ran in /root/game\n')
  expect(readFileSync(shot, 'utf8')).toBe('ran in /tree/game\n')
  expect(readFileSync(elsewhere, 'utf8')).toBe('ran in /tree/game\n')
})
