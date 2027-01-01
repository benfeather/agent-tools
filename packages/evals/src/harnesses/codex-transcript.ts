import { z } from 'zod'

import {
  EMPTY_TRANSCRIPT,
  parseJsonLines,
  type Tokens,
  type ToolCall,
  type Transcript,
} from '../transcript.ts'

const ITEM = z.looseObject({ type: z.string(), command: z.string().optional() })

const ITEM_COMPLETED = z.object({ type: z.literal('item.completed'), item: ITEM })

/** The tokens some model calls used, as Codex reports them everywhere. */
export const CODEX_USAGE = z.object({
  input_tokens: z.number(),
  cached_input_tokens: z.number(),
  cache_write_input_tokens: z.number().default(0),
  output_tokens: z.number(),
})

const TURN_COMPLETED = z.object({ type: z.literal('turn.completed'), usage: CODEX_USAGE })

/** Items that are the model talking, not calling a tool. */
const MESSAGES = new Set(['agent_message'])

/** Items that are neither a tool call nor a message: the model thinking, or the harness failing. */
const NOT_STEPS = new Set(['reasoning', 'error'])

/** Item fields that hold what a tool returned rather than what it was asked, so name no file it opened. */
const OUTPUT_FIELDS = new Set(['aggregated_output', 'result', 'output', 'error'])

/**
 * Reduces a completed item to a tool call: a command's own text, or the item's inputs.
 *
 * @param item - The completed item.
 * @returns The tool call.
 */
function toToolCall(item: z.infer<typeof ITEM>): ToolCall {
  const inputs = Object.fromEntries(Object.entries(item).filter(([key]) => !OUTPUT_FIELDS.has(key)))
  return { tool: item.type, text: item.command ?? JSON.stringify(inputs) }
}

/**
 * Adds up token counts, splitting cached input out.
 *
 * @param usages - The counts.
 * @returns Their sum, or null when there are none to say what was used.
 */
export function sumTokens(usages: readonly z.infer<typeof CODEX_USAGE>[]): Tokens | null {
  if (usages.length === 0) return null
  return usages.reduce<Tokens>(
    (sum, usage) => ({
      input: sum.input + usage.input_tokens - usage.cached_input_tokens,
      output: sum.output + usage.output_tokens,
      cacheRead: sum.cacheRead + usage.cached_input_tokens,
      cacheWrite: sum.cacheWrite + usage.cache_write_input_tokens,
    }),
    { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
  )
}

/**
 * Reads `codex exec --json`'s transcript. Codex reports neither a cost nor its request
 * count, so turns are the tool calls and messages it made.
 *
 * @param text - The transcript.
 * @returns What it says happened.
 */
export function parseCodexTranscript(text: string): Transcript {
  const events = parseJsonLines(text)
  const steps = events.flatMap((event) => {
    const completed = ITEM_COMPLETED.safeParse(event)
    return completed.success && !NOT_STEPS.has(completed.data.item.type)
      ? [completed.data.item]
      : []
  })
  const usages = events.flatMap((event) => {
    const turn = TURN_COMPLETED.safeParse(event)
    return turn.success ? [turn.data.usage] : []
  })
  return {
    ...EMPTY_TRANSCRIPT,
    completed: usages.length > 0,
    turns: usages.length > 0 ? steps.length : null,
    tokens: sumTokens(usages),
    toolCalls: steps.filter(({ type }) => !MESSAGES.has(type)).map((item) => toToolCall(item)),
  }
}
