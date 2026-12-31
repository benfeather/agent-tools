import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { type HeldSession, runHeld } from '../src/call-limit.ts'
import { spawnExec } from '../src/exec.ts'
import type { WatchedLimit } from '../src/harness.ts'
import { codexProgress } from '../src/harnesses/codex-session.ts'

let home = ''

beforeAll(async () => {
  home = await mkdtemp(join(tmpdir(), 'evals-limit-'))
})

afterAll(async () => {
  await rm(home, { recursive: true, force: true })
})

/** Codex's log lines for one answer that asks for a tool, and what the tool returned. */
const ASKED = [
  '{"type":"response_item","payload":{"type":"custom_tool_call","call_id":"c"}}',
  '{"type":"token_usage_record","payload":{"usage":{"input_tokens":30,"cached_input_tokens":20,"output_tokens":4}}}',
]
const RETURNED =
  '{"type":"response_item","payload":{"type":"custom_tool_call_output","call_id":"c"}}'

/**
 * Runs an agent that writes a log, held to two turns.
 *
 * @param name - The log's name.
 * @param lines - What it logs.
 * @param after - What it does then.
 * @returns How it ended.
 */
function heldToTwo(name: string, lines: readonly string[], after: string): Promise<HeldSession> {
  const limit: WatchedLimit = { log: `${name}.jsonl`, progress: codexProgress }
  const script = `printf '%s\\n' "$1" > "$2"; ${after}`
  return runHeld(limit, 2, home, (args, signal) =>
    spawnExec(
      ['sh', '-c', script, 'agent', lines.join('\n'), join(home, `${name}.jsonl`), ...args],
      signal === undefined ? {} : { signal },
    ),
  )
}

const TURN = [...ASKED, RETURNED]

describe('runHeld, watching a log', () => {
  it('stops an agent that would go past its turns, with what they used', async () => {
    const { result, stopped, progress } = await heldToTwo(
      'stopped',
      [...TURN, ...TURN],
      'exec sleep 60',
    )
    expect(stopped).toBe(true)
    expect(result.exitCode).not.toBe(0)
    expect(progress).toMatchObject({ calls: 2, tokens: { input: 20, output: 8, cacheRead: 40 } })
  })

  it('leaves one alone whose last turn is its reply', async () => {
    const { result, stopped } = await heldToTwo('finished', [...TURN, ASKED[1]!], 'echo done')
    expect(stopped).toBe(false)
    expect(result).toMatchObject({ exitCode: 0, stdout: 'done\n' })
  })
})

describe('codexProgress', () => {
  it.each([
    ['its last tool is still running', ASKED, false],
    ['its last tool returned', [...ASKED, RETURNED], true],
    ['its last answer was its reply', [...ASKED, RETURNED, ASKED[1]!], false],
    ['the log’s last line is half written', [...ASKED, RETURNED.slice(0, 40)], false],
  ])('says whether another call comes next when %s', (_, lines, callsAgain) => {
    expect(codexProgress(lines.join('\n')).callsAgain).toBe(callsAgain)
  })
})
