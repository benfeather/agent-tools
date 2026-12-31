import { z } from 'zod'

import type { SessionProgress, ThreadReplay } from '../harness.ts'
import type { ThreadStep } from '../thread.ts'
import { parseJsonLines } from '../transcript.ts'
import { codexCalls, SAVED_AT } from './codex-calls.ts'
import { sumTokens } from './codex-transcript.ts'

/** The replayed session's id, which only has to be a UUID: a sandbox holds no other session. */
const SESSION = '5e551011-0000-7000-8000-000000000001'

/** Where Codex logs its sessions, a file each. */
export const CODEX_SESSION_LOG = '.codex/sessions/*/*/*/*.jsonl'

/**
 * Turns a step into the items Codex would have logged for it: a command is a call of its shell
 * tool and the output.
 *
 * @param step - The step.
 * @param place - Its place in the thread, which names its call.
 * @returns The items.
 */
function itemsOf(step: ThreadStep, place: number): object[] {
  if ('user' in step) {
    return [{ type: 'message', role: 'user', content: [{ type: 'input_text', text: step.user }] }]
  }
  if ('assistant' in step) {
    const content = [{ type: 'output_text', text: step.assistant }]
    return [{ type: 'message', role: 'assistant', content }]
  }
  const call = { call_id: `call_thread${place}` }
  const { ran: cmd, output } = step
  return [
    { type: 'function_call', name: 'exec_command', arguments: JSON.stringify({ cmd }), ...call },
    { type: 'function_call_output', output, ...call },
  ]
}

/** Gives Codex a thread as a session it logged, for `codex exec resume`. */
export const codexReplay: ThreadReplay = {
  files: (thread, { cwd }) => {
    const meta = { id: SESSION, timestamp: SAVED_AT, cwd, originator: 'codex_exec' }
    const lines = [
      { type: 'session_meta', payload: { ...meta, cli_version: '0.180.0', source: 'exec' } },
      ...thread
        .flatMap((step, place) => itemsOf(step, place))
        .map((payload) => ({ type: 'response_item', payload })),
    ].map((line) => JSON.stringify({ timestamp: SAVED_AT, ...line }))
    const file = `.codex/sessions/2026/01/01/rollout-2026-01-01T00-00-00-${SESSION}.jsonl`
    return { [file]: `${lines.join('\n')}\n` }
  },
  args: ['resume', SESSION],
}

/**
 * Reads how far a Codex session has come from its log.
 *
 * @param text - The log so far.
 * @returns The model calls begun, whether another comes next, and the tokens they used.
 */
export function codexProgress(text: string): SessionProgress {
  const { calls, callsAgain, usages } = codexCalls(text)
  return { calls, callsAgain, tokens: sumTokens(usages) }
}

/** The items of the output that no tool made. */
const TALK: ReadonlySet<string> = new Set(['agent_message', 'reasoning'])

const SHOWN = z.object({
  type: z.string().startsWith('item.'),
  item: z.object({ type: z.string(), text: z.string().optional() }),
})

/**
 * Cuts from Codex's output what the model said and thought in the calls past its last. Codex prints
 * what it said in the order it logs it, so once the last call has asked for its tools, anything
 * said past as many sayings as the calls it may make hold is another call's, logged yet or not. The
 * tools of such a call were refused, and a refused tool leaves no command in the output.
 *
 * @param stdout - The output.
 * @param log - The session's finished log.
 * @param maxTurns - The calls to keep.
 * @returns The output, whole when no call past the last could have begun.
 */
export function cutCodexOutput(stdout: string, log: string, maxTurns: number): string {
  const { calls, lastAsked, said } = codexCalls(log)
  if (calls < maxTurns || (calls === maxTurns && !lastAsked)) return stdout
  const own = said.filter(({ call, text }) => call <= maxTurns && text !== '')
  const ownTexts = new Set(own.map(({ text }) => text))
  const pastTexts = new Set(said.filter(({ call }) => call > maxTurns).map(({ text }) => text))
  const lines = stdout.split('\n').map((line) => ({
    line,
    item: SHOWN.safeParse(parseJsonLines(line)[0]).data?.item,
  }))
  const lastTool = lines.findLastIndex(({ item }) => item !== undefined && !TALK.has(item.type))
  let place = 0
  return lines
    .filter(({ item }, index) => {
      if (item?.type === 'reasoning') return index < lastTool
      if (item?.type !== 'agent_message') return true
      const { text = '' } = item
      place += 1
      return place <= own.length && (ownTexts.has(text) || !pastTexts.has(text))
    })
    .map(({ line }) => line)
    .join('\n')
}
