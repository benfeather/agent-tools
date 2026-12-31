import { mkdir, mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { type ExecResult, spawnExec } from '../src/exec.ts'
import { TASKS } from './harness-fixtures.ts'
import { pathWithoutClis } from './without-clis.ts'

const CLI = join(import.meta.dirname, '../src/cli.ts')

let scratch = ''
let path = ''

beforeAll(async () => {
  scratch = await mkdtemp(join(tmpdir(), 'evals-no-cli-'))
  await mkdir(join(scratch, 'home'))
  path = await pathWithoutClis(join(scratch, 'tools'))
})

afterAll(async () => {
  await rm(scratch, { recursive: true, force: true })
})

/**
 * Runs `skill-evals run` on a machine with no harness's CLI.
 *
 * @param harness - The harness asked for.
 * @param credential - The credential variables set.
 * @returns What it left behind.
 */
function runWith(harness: string, credential: Record<string, string>): Promise<ExecResult> {
  const fixture = join(TASKS, 'synthetic-greet')
  const flags = ['--harness', harness, '--condition', 'none', '--runs', join(scratch, 'runs')]
  return spawnExec(['bun', CLI, 'run', '--fixture', fixture, ...flags], {
    env: { PATH: path, HOME: join(scratch, 'home'), TMPDIR: tmpdir(), ...credential },
  })
}

describe('a run on a machine without the harness’s CLI', () => {
  it.each([
    ['claude', { CLAUDE_CODE_OAUTH_TOKEN: 'none' }, '@anthropic-ai/claude-code'],
    ['codex', { CODEX_API_KEY: 'none' }, '@openai/codex'],
    ['grok', { XAI_API_KEY: 'none' }, '@xai-official/grok'],
  ])(
    'asks for a credential first, then says how to install %s',
    async (harness, credential, pack) => {
      const [bare, held] = await Promise.all([runWith(harness, {}), runWith(harness, credential)])
      expect(bare).toMatchObject({
        exitCode: 2,
        stderr: expect.stringContaining('(no-credential)'),
      })
      expect(held).toMatchObject({
        exitCode: 2,
        stderr: expect.stringContaining('(not-installed)'),
      })
      expect(held.stderr).toContain(pack)
      expect(bare.stderr + held.stderr).not.toMatch(/^\s+at /mu)
    },
  )
})
