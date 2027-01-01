// Help and mistakes are answered without Blender, which takes seconds to start.
import { chmodSync, existsSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { beforeAll, expect, it, vi } from 'vitest'

import { parseArguments } from '../src/args.ts'
import { main } from '../src/cli.ts'
import { scratch, session } from './fake.ts'

let blender = ''
let mark = ''
beforeAll(() => {
  const dir = scratch()
  blender = join(dir, 'blender')
  mark = join(dir, 'started')
  writeFileSync(blender, `#!/bin/sh\ntouch '${mark}'\n`)
  chmodSync(blender, 0o755)
})

/**
 * Runs a command line with a Blender that notes each time it starts.
 * @param argv - The command line.
 * @returns Its exit code, what it printed, and whether Blender started.
 */
async function answered(argv: readonly string[]) {
  rmSync(mark, { force: true })
  let printed = ''
  const write = (text: string | Uint8Array) => {
    printed += String(text)
    return true
  }
  const streams = [process.stdout, process.stderr].map((stream) =>
    vi.spyOn(stream, 'write').mockImplementation(write),
  )
  try {
    const code = await main(argv, session(blender))
    return { code, printed, started: existsSync(mark) }
  } finally {
    for (const stream of streams) stream.mockRestore()
  }
}

it('a run does start the Blender this suite watches', async () => {
  expect(await answered(['run', 'make.py'])).toMatchObject({ started: true })
})

const helps = [
  [],
  ['--help'],
  ['audit', '--help'],
  ['sheet', 'model.glb', '-h'],
  ['job', 'start', 'audit', '--help'],
  ['help', 'gui'],
  ['run', '--help'],
  ['gui', '--help'],
  ['gui', 'stop', '--help'],
  ['doctor', '--help'],
  ['job', '--help'],
  ['job', 'start', '--help'],
  ['job', 'wait', '--help'],
]

it.each(helps.map((argv) => [argv]))('%j prints help and starts no Blender', async (argv) => {
  const { code, printed, started } = await answered(argv)
  expect({ code, started }).toEqual({ code: 0, started: false })
  expect(printed).toMatch(/^usage: blender-cli/u)
})

it("a --help after run's -- is the script's, in a job too", async () => {
  expect(await answered(['run', 'make.py', '--', '--help'])).toMatchObject({ started: true })
  expect(parseArguments(['job', 'start', 'run', 'make.py', '--', '--help']).command.kind).toBe(
    'job start',
  )
})

const mistakes = [
  ['bake'],
  ['--timeout', 'soon', 'doctor'],
  ['run'],
  ['run', '--nope', 'make.py'],
  ['run', 'missing.py'],
  ['run', '--blend', 'missing.blend', 'make.py'],
  ['doctor', 'extra'],
  ['gui', '--port', 'none'],
  ['gui', '--open'],
  ['gui', 'a.blend', 'b.blend'],
  ['gui', 'stop', 'extra'],
  ['job'],
  ['job', 'start'],
  ['job', 'start', 'doctor'],
  ['job', 'start', 'run', 'missing.py'],
  ['job', 'wait'],
  ['job', 'cancel'],
  ['job', 'pause', 'J'],
  ['job', 'start', 'audit', '--nope'],
  ['audit', '--nope'],
  ['audit', 'missing.glb'],
  ['audit', 'missing.glb', 'extra'],
  ['sheet', 'missing.glb'],
]

it.each(mistakes.map((argv) => [argv]))('%j is refused and starts no Blender', async (argv) => {
  const { code, printed, started } = await answered(argv)
  expect({ code, started }).toEqual({ code: 1, started: false })
  expect(printed).toContain('INVALID_ARGUMENT')
})
