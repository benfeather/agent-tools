import { chmod, mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { delimiter, join } from 'node:path'

import { afterEach, beforeEach, expect, it } from 'vitest'

import { grok } from '../src/harnesses/grok.ts'
import { greetContext, runGreet } from './greet-run.ts'
import { greetWith } from './harness-fixtures.ts'

/**
 * A stand-in for the Grok CLI, which prints a recorded run whose agent then left a server running. As the real one
 * does, it gives up on the server with exit 1, unless told not to wait for it.
 */
const GROK = `#!/bin/sh
case "$*" in
  --version) echo 'grok 0.0.0'; exit ;;
  'inspect --json')
    echo '{"skills":[{"name":"shell-style","source":{"type":"user","path":"/shell-style/SKILL.md"}}]}'
    exit ;;
  *'--model listing'*) exit ;;
esac
cat '${join(import.meta.dirname, 'transcripts', 'grok.jsonl')}'
case " $* " in *' --no-wait-for-background '*) exit ;; esac
echo 'Error: the wait for background work ran out after 600s' >&2
exit 1
`

let work = ''

beforeEach(async () => {
  work = await mkdtemp(join(tmpdir(), 'evals-grok-background-'))
  await mkdir(join(work, 'bin'))
  await writeFile(join(work, 'bin', 'grok'), GROK)
  await chmod(join(work, 'bin', 'grok'), 0o755)
})

afterEach(async () => {
  await rm(work, { recursive: true, force: true })
})

it('a Grok run that leaves a background process ends well, as its turn did', async () => {
  const PATH = [join(work, 'bin'), Bun.env['PATH']].join(delimiter)
  const ownEnv = Object.fromEntries(
    Object.entries(Bun.env).filter((each): each is [string, string] => each[1] !== undefined),
  )
  // A command given no environment, as the version's is, runs in this process's.
  const exec: typeof greetContext.exec = (command, options) =>
    greetContext.exec(command, { env: { ...ownEnv, PATH }, ...options })
  const { ending } = await runGreet(
    await greetWith(work, {}),
    join(work, 'runs'),
    { harness: grok },
    { ...greetContext, exec, parentEnv: { PATH, XAI_API_KEY: 'none' } },
  )
  expect(ending).toMatchObject({ ok: true })
})
