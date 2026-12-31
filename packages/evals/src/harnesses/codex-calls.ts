import { z } from 'zod'

import { parseJsonLines } from '../transcript.ts'
import { CODEX_USAGE } from './codex-transcript.ts'

/** When a replayed session was saved: a line of the log with this time was never the model's own. */
export const SAVED_AT = '2026-01-01T00:00:00.000Z'

const ITEM = z.object({
  type: z.literal('response_item'),
  payload: z.object({
    type: z.string(),
    role: z.string().optional(),
    call_id: z.string().optional(),
    content: z.unknown().optional(),
  }),
})

const ANSWERED = z.object({
  type: z.literal('token_usage_record'),
  payload: z.object({ usage: CODEX_USAGE }),
})

const REPLAYED = z.object({ timestamp: z.literal(SAVED_AT) })

const TEXTS = z.array(z.object({ text: z.string() }))

/** Something the model said, and in which of its calls, from 1. */
export interface Saying {
  readonly call: number
  readonly text: string
}

/**
 * Tells whether an item is part of a model's answer, rather than what it was told.
 *
 * @param item - The item.
 * @returns True for something said, thought or asked of a tool.
 */
function isAnswer(item: z.infer<typeof ITEM>['payload']): boolean {
  return item.role === 'assistant' || item.type === 'reasoning' || item.type.endsWith('_call')
}

/** The model calls a session's log shows. */
export interface LoggedCalls {
  /** How many were begun, whether or not their usage was logged. */
  readonly calls: number
  /** Whether the last asked for tools and each has returned, so another call comes next. */
  readonly callsAgain: boolean
  /** Whether the last asked for a tool, returned or not. */
  readonly lastAsked: boolean
  readonly usages: readonly z.infer<typeof CODEX_USAGE>[]
  readonly said: readonly Saying[]
}

/** Follows a session's log line by line, telling its model calls apart. */
class CallReader implements LoggedCalls {
  /** How many calls were begun, whether or not their usage was logged. */
  calls = 0
  /** Whether the last call asked for a tool, returned or not. */
  lastAsked = false
  readonly usages: z.infer<typeof CODEX_USAGE>[] = []
  readonly said: Saying[] = []
  readonly #waiting = new Set<string>()
  #open = false

  /**
   * Tells whether another call comes next: the last asked for tools and each has returned.
   *
   * @returns True when one does.
   */
  get callsAgain(): boolean {
    return !this.#open && this.lastAsked && this.#waiting.size === 0
  }

  /**
   * Reads the tokens a call used, which end it.
   *
   * @param usage - The tokens.
   */
  used(usage: z.infer<typeof CODEX_USAGE>): void {
    this.#begin()
    this.usages.push(usage)
    this.#open = false
  }

  /**
   * Reads an item: part of a call, or what a tool returned, which ends one too.
   *
   * @param item - The item.
   */
  item(item: z.infer<typeof ITEM>['payload']): void {
    const { type, call_id: id, content } = item
    if (type.endsWith('_output')) {
      if (id !== undefined) this.#waiting.delete(id)
      this.#open = false
      return
    }
    if (!isAnswer(item)) return
    this.#begin()
    if (type.endsWith('_call')) {
      this.lastAsked = true
      if (id !== undefined) this.#waiting.add(id)
    } else if (type === 'message') {
      const texts = TEXTS.safeParse(content).data ?? []
      this.said.push({ call: this.calls, text: texts.map(({ text }) => text).join('') })
    }
  }

  /** Begins a call unless one is unfinished. */
  #begin(): void {
    if (this.#open) return
    this.calls += 1
    this.#open = true
    this.lastAsked = false
  }
}

/**
 * Splits a session's log into the model's calls by where its lines stand. Codex logs what a call
 * said and the tools it asked for, then the tokens it used, then what each tool returned. So a call
 * ends at its tokens or, when they never came, at a tool's return, and the next answer begins another.
 *
 * @param text - The log so far, whose last line may be half written.
 * @returns The calls, less a replayed thread's.
 */
export function codexCalls(text: string): LoggedCalls {
  const reader = new CallReader()
  for (const line of parseJsonLines(text)) {
    if (REPLAYED.safeParse(line).success) continue
    const answer = ANSWERED.safeParse(line).data
    if (answer !== undefined) reader.used(answer.payload.usage)
    const item = ITEM.safeParse(line).data
    if (item !== undefined) reader.item(item.payload)
  }
  return reader
}
