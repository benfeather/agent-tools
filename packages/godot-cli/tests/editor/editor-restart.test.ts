// An editor that is slow to close or to answer: each test waits out a deadline of the editor's own.
import { readFileSync } from 'node:fs'

import { alive } from '@agent-tools/engine-runtime'
import { afterEach, expect, it } from 'vitest'
import { z } from 'zod'

import { editorProject } from '../support/editor-project.ts'
import { cli, humanEditor } from '../support/fakes.ts'
import { defined, unhurriedS } from '../support/fixtures.ts'

const cleanup: (() => void)[] = []
afterEach(() => {
  for (const close of cleanup.splice(0).toReversed()) close()
})

const project = () =>
  editorProject((close) => {
    cleanup.push(close)
  })

it('restart closes an editor the human started, reopens it on its display and waits for its registration', async () => {
  const { root, f } = project()
  const human = await humanEditor(f, root, { DISPLAY: ':human', FAKE_TERM_DELAY: '1' })
  const result = cli(
    root,
    ['editor', 'restart', '--grace', '5', '--timeout', String(unhurriedS)],
    f.env(),
  )
  expect(result.error).toBeNull()
  const data = z
    .looseObject({
      closed: z.array(z.looseObject({ pid: z.number(), forced: z.boolean() })),
      registry: z.looseObject({ pid: z.number() }),
    })
    .parse(result.data)
  expect(data.closed).toEqual([{ pid: human, forced: false }])
  expect(alive(human)).toBe(false)
  expect(data.registry.pid).not.toBe(human)
  expect(alive(data.registry.pid)).toBe(true)
  // macOS's editors all open on the one desktop, whatever DISPLAY says
  const display = process.platform === 'linux' ? ':human' : 'none'
  expect(readFileSync(f.godotLog, 'utf8').split('\n')).toContain(
    `editor ${data.registry.pid} ${display}`,
  )
})

it('start says the editor never answered, and that it still runs, rather than returning early', () => {
  const { root, f } = project()
  // The whole timeout runs out, since no call is ever answered; it outlasts the editor's
  // registration, which takes about 5 s on a starved CPU, so the error is the answer's.
  const result = cli(
    root,
    ['editor', 'start', '--timeout', '8'],
    f.env({ FAKE_FAIL: 'editor_get_console' }),
  )
  expect(result.error?.code).toBe('EDITOR_NOT_READY')
  expect(result.error?.message).toContain('still running')
  expect(
    z.looseObject({ tries: z.number() }).parse(defined(result.error).details).tries,
  ).toBeGreaterThan(0)
})

it('restart kills an editor that ignores the request to quit once its grace runs out, then gives the new one its whole timeout', async () => {
  const { root, f } = project()
  const human = await humanEditor(f, root, { FAKE_IGNORE_TERM: '1' })
  // Closing takes the grace and SIGTERM's 2 s, more than the whole timeout, which is the new
  // editor's own and outlasts its registration (about 5 s on a starved CPU).
  const result = cli(root, ['editor', 'restart', '--grace', '7', '--timeout', '8'], f.env())
  expect(result.error).toBeNull()
  expect(z.looseObject({ closed: z.array(z.unknown()) }).parse(result.data).closed).toEqual([
    { pid: human, forced: true },
  ])
})
