import { writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { expect, it } from 'vitest'

import { runRequest } from '../src/execute.ts'
import { scratch } from './fake.ts'

it("a run's script and --blend file are found from the caller's folder", () => {
  const cwd = scratch()
  const command = {
    kind: 'run',
    script: 'make.py',
    args: [],
    gpu: false,
    blend: 'a.blend',
  } as const
  writeFileSync(join(cwd, 'make.py'), '')
  writeFileSync(join(cwd, 'a.blend'), '')
  expect(runRequest(command, cwd)).toMatchObject({
    script: join(cwd, 'make.py'),
    blend: join(cwd, 'a.blend'),
  })
})
