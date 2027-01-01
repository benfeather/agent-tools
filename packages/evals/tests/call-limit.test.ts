import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { type HeldSession, runHeld } from '../src/call-limit.ts'
import { spawnExec } from '../src/exec.ts'
import type { WatchedLimit } from '../src/harness.ts'
import { codexGate } from '../src/harnesses/codex-gate.ts'
import { codexProgress, cutCodexOutput } from '../src/harnesses/codex-session.ts'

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
  const limit: WatchedLimit = {
    log: `${name}.jsonl`,
    progress: codexProgress,
    gate: () => ({
      files: {},
      args: [],
      program: 'sh',
      supported: { command: ['true'], shows: '' },
    }),
    cut: cutCodexOutput,
  }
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

describe('a call Codex makes past its last', () => {
  /**
   * Codex's log line for something it said.
   *
   * @param text - The text.
   * @returns The line.
   */
  const said = (text: string): string =>
    JSON.stringify({
      type: 'response_item',
      payload: { type: 'message', role: 'assistant', content: [{ type: 'output_text', text }] },
    })
  /**
   * The line of its output for the same.
   *
   * @param text - The text.
   * @returns The line.
   */
  const says = (text: string): string =>
    JSON.stringify({ type: 'item.completed', item: { type: 'agent_message', text } })

  it('is marked, and what it said is cut from what is kept of the run', async () => {
    const log = [said('one'), ...TURN, said('two'), ...TURN, said('three'), ASKED[1]!]
    const { result, stopped, overshot } = await heldToTwo(
      'overshot',
      log,
      `printf '%s\\n' '${says('one')}' '${says('two')}' '${says('three')}'`,
    )
    expect({ stopped, overshot }).toEqual({ stopped: true, overshot: 1 })
    expect(result.stdout).toBe(`${says('one')}\n${says('two')}\n`)
  })

  it('is cut though it was stopped before its tokens were logged, or before it was logged', async () => {
    const before = [said('one'), ...TURN, said('two'), ...TURN]
    const print = `printf '%s\\n' '${says('one')}' '${says('two')}' '${says('two')}'`
    const kept = `${says('one')}\n${says('two')}\n`
    const begun = await heldToTwo('begun', [...before, said('two')], print)
    expect(begun.result.stdout).toBe(kept)
    expect(begun).toMatchObject({ stopped: true, overshot: 1 })
    expect((await heldToTwo('unlogged', before, print)).result.stdout).toBe(kept)
  })

  it('leaves nothing to trust when the log is missing or shows no call', async () => {
    const run = heldToTwo('elsewhere', TURN, 'rm "$2"; echo done')
    await expect(run).rejects.toMatchObject({ reason: 'no-turn-limit' })
    // A dangling link is listed but can't be read, as a log deleted between the two is.
    const vanished = heldToTwo('vanished', TURN, 'rm "$2"; ln -s gone "$2"; echo done')
    await expect(vanished).rejects.toMatchObject({ reason: 'no-turn-limit' })
    await expect(heldToTwo('odd', ['{"type":"other"}'], 'echo done')).rejects.toMatchObject({
      reason: 'no-turn-limit',
    })
  })

  it.each([
    ['names no log', '{}'],
    ['names a null log', '{"transcript_path":null}'],
    ['names an empty path', '{"transcript_path":""}'],
    ['is empty', ''],
  ])('is refused a tool when the hook’s input %s', async (_, input) => {
    const [script = ''] = Object.values(codexGate(2).files)
    const { exitCode, stdout } = await spawnExec(['sh', '-c', script], { input, cwd: home })
    expect(exitCode !== 0 || stdout.includes('deny')).toBe(true)
  })

  it.each([
    ['of the last call, before its tokens are logged', [...TURN, ASKED[0]!], false],
    ['of the last call, while another of its tools runs', [...TURN, ...ASKED], false],
    ['of the call after it, logged or not yet', [...TURN, ...TURN], true],
    ['of the call after it, once logged', [...TURN, ...TURN, ASKED[0]!], true],
    [
      'of the call after it, when no tokens were ever logged',
      [ASKED[0]!, RETURNED, ASKED[0]!, RETURNED, ASKED[0]!],
      true,
    ],
    ['when the log holds nothing of a session', ['{"type":"other"}'], true],
    ['when it can’t read the log', undefined, true],
  ])('is refused a tool: %s', async (_, lines, refused) => {
    const dir = await mkdtemp(join(home, 'gate-'))
    const gate = codexGate(2)
    const script = Object.entries(gate.files).find(([path]) => path.endsWith('.sh'))?.[1] ?? ''
    const log = join(dir, 'log.jsonl')
    if (lines !== undefined) await Bun.write(log, `${lines.join('\n')}\n`)
    const input = JSON.stringify({ session_id: 's', transcript_path: log, tool_name: 'Bash' })
    const { exitCode, stdout } = await spawnExec(['sh', '-c', script], { input })
    expect(exitCode !== 0 || stdout.includes('deny')).toBe(refused)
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
