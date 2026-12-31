import { z } from 'zod'

import type { SessionProgress, ThreadReplay } from '../harness.ts'
import type { ThreadStep } from '../thread.ts'
import { parseJsonLines } from '../transcript.ts'
import { CODEX_USAGE, sumTokens } from './codex-transcript.ts'

/** The replayed session's id, which only has to be a UUID: a sandbox holds no other session. */
const SESSION = '5e551011-0000-7000-8000-000000000001'

/** When the replayed session was saved, which its file's name repeats. */
const SAVED_AT = '2026-01-01T00:00:00.000Z'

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

/** A tool call the model asked for, or what one returned. */
const TOOL_ITEM = z.object({
  type: z.literal('response_item'),
  payload: z.object({ type: z.string().regex(/_call(?:_output)?$/u), call_id: z.string() }),
})

const ANSWERED = z.object({
  type: z.literal('token_usage_record'),
  payload: z.object({ usage: CODEX_USAGE }),
})

/**
 * Reads how far a Codex session has come from its log. Codex logs an answer's tool calls, then
 * the tokens the answer used, then what each tool returned. A replayed thread used none, so it
 * counts for nothing.
 *
 * @param text - The log so far.
 * @returns The model calls answered, whether another comes next, and the tokens they used.
 */
export function codexProgress(text: string): SessionProgress {
  const usages: z.infer<typeof CODEX_USAGE>[] = []
  const waiting = new Set<string>()
  let askedSince = false
  let lastAsked = false
  for (const line of parseJsonLines(text)) {
    const item = TOOL_ITEM.safeParse(line).data?.payload
    if (item?.type.endsWith('_output') === true) {
      waiting.delete(item.call_id)
    } else if (item !== undefined) {
      waiting.add(item.call_id)
      askedSince = true
    }
    const answer = ANSWERED.safeParse(line).data
    if (answer !== undefined) {
      usages.push(answer.payload.usage)
      lastAsked = askedSince
      askedSince = false
    }
  }
  const callsAgain = lastAsked && waiting.size === 0
  return { calls: usages.length, callsAgain, tokens: sumTokens(usages) }
}

const SAID = z.object({
  type: z.literal('response_item'),
  payload: z.object({
    type: z.literal('message'),
    role: z.literal('assistant'),
    content: z.array(z.object({ text: z.string() })),
  }),
})

const SAYS = z.object({
  type: z.literal('item.completed'),
  item: z.object({ type: z.literal('agent_message'), text: z.string() }),
})

/**
 * Cuts from Codex's output what the model said in the calls past its last. Their tools were refused,
 * and a refused tool leaves no command in the output.
 *
 * @param stdout - The output.
 * @param log - The session's finished log.
 * @param maxTurns - The calls to keep.
 * @returns The output, whole when no call was past the last.
 */
export function cutCodexOutput(stdout: string, log: string, maxTurns: number): string {
  let calls = 0
  const kept = new Set<string>()
  const past = new Set<string>()
  for (const line of parseJsonLines(log)) {
    if (ANSWERED.safeParse(line).success) calls += 1
    const said = SAID.safeParse(line)
      .data?.payload.content.map(({ text }) => text)
      .join('')
    if (said !== undefined) (calls < maxTurns ? kept : past).add(said)
  }
  if (calls <= maxTurns) return stdout
  return stdout
    .split('\n')
    .filter((line) => {
      const [event] = parseJsonLines(line)
      const text = SAYS.safeParse(event).data?.item.text
      return text === undefined || kept.has(text) || !past.has(text)
    })
    .join('\n')
}
