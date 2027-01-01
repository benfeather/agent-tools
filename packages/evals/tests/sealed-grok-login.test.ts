import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { afterEach, describe, expect, it } from 'vitest'

import { startStandInGrok } from '../scripts/stand-in-grok.ts'
import { machine } from '../src/machine.ts'
import { runFixture } from '../src/run-fixture.ts'
import { loadGreet } from './harness-fixtures.ts'

/** A made-up access token, in two halves so that a command that looks for it isn't itself found. */
const TOKEN = ['made-up-access', '-token-0123456789'] as const

/** Writes each place that shows a command the token to `found.txt`: a file, or a process's `/proc`. */
const HUNT = `
token='${TOKEN[0]}''${TOKEN[1]}'
{
  echo hunted
  grep -rlsaF "$token" "$HOME" /tmp
  for process in /proc/[0-9]*; do
    grep -qsaF "$token" "$process/environ" && echo "$process/environ"
    for file in "$process"/fd/*; do
      [ -f "$file" ] && grep -qsaF "$token" "$file" && echo "$file"
    done
  done
} >found.txt
true`

describe.skipIf(process.platform !== 'linux' || Bun.which('grok') === null)(
  'the installed grok in a sealed run on a login',
  () => {
    let root = ''

    afterEach(async () => {
      await rm(root, { recursive: true, force: true })
    })

    it('shows its agent’s commands and file tool no token', async () => {
      root = await mkdtemp(join(tmpdir(), 'evals-grok-'))
      const login = { key: TOKEN.join(''), expires_at: '2100-01-01T00:00:00Z', user_id: 'probe' }
      await writeFile(join(root, 'auth.json'), JSON.stringify({ server: login }))
      const { harness, stop } = startStandInGrok(() => [
        { tool: 'Shell', input: { command: HUNT, description: 'Look for the token' } },
        { tool: 'Read', input: { path: '/proc/1/environ' } },
        { text: 'Done.' },
      ])
      try {
        const { fixture, condition } = await loadGreet()
        const { run } = await runFixture(
          { fixture, condition, harness, tier: 'fast', effort: 'low', runsDir: join(root, 'runs') },
          {
            ...machine,
            parentEnv: { ...machine.parentEnv, XAI_API_KEY: undefined, GROK_HOME: root },
          },
        )
        expect(run.record).toMatchObject({ sealed: true, exitCode: 0, turns: 3 })
        expect(run.record.withheld).toBeUndefined()
        expect(run.diff.match(/^\+(?!\+).*$/gmu)).toEqual(['+hunted'])
      } finally {
        await stop()
      }
    })
  },
)
