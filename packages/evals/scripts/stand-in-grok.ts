import { z } from 'zod'

import type { Harness } from '../src/harness.ts'
import { grok } from '../src/harnesses/grok.ts'

/** A tool the stand-in calls, or what it says. */
export type Reply = { readonly tool: string; readonly input: object } | { readonly text: string }

/** What is read of a model request. */
const MODEL_REQUEST = z.object({
  messages: z.array(z.unknown()),
  tools: z.array(z.unknown()).default([]),
})

/** A request for the agent's next turn. */
export type ModelRequest = z.infer<typeof MODEL_REQUEST>

/**
 * Formats a reply as a chat completion's server-sent events.
 *
 * @param reply - The reply.
 * @param id - The tool call's id.
 * @returns The response.
 */
function streamed(reply: Reply, id: string): Response {
  const called = 'tool' in reply
  const delta = called
    ? {
        tool_calls: [
          {
            index: 0,
            id,
            type: 'function',
            function: { name: reply.tool, arguments: JSON.stringify(reply.input) },
          },
        ],
      }
    : { content: reply.text }
  const usage = {
    prompt_tokens: 1000,
    completion_tokens: 20,
    total_tokens: 1020,
    prompt_tokens_details: { cached_tokens: 600 },
  }
  const base = { id: 'reply', object: 'chat.completion.chunk', created: 0, model: 'stand-in' }
  const events = [
    {
      ...base,
      choices: [{ index: 0, delta: { role: 'assistant', ...delta }, finish_reason: null }],
    },
    {
      ...base,
      choices: [{ index: 0, delta: {}, finish_reason: called ? 'tool_calls' : 'stop' }],
      usage,
    },
  ]
  const body = [...events.map((event) => JSON.stringify(event)), '[DONE]']
  return new Response(body.map((event) => `data: ${event}\n\n`).join(''), {
    headers: { 'Content-Type': 'text/event-stream' },
  })
}

/** Grok on a stand-in for its model. */
export interface StandInGrok {
  readonly harness: Harness
  readonly stop: () => Promise<void>
}

/**
 * Starts a stand-in on localhost for the model of one Grok run, which costs nothing and needs no key.
 *
 * @param repliesTo - Given the agent's first request, what to reply to it and each one after.
 * @returns The Grok harness, with every tier on the stand-in, and what stops it.
 */
export function startStandInGrok(
  repliesTo: (first: ModelRequest) => readonly Reply[],
): StandInGrok {
  let replies: readonly Reply[] | undefined
  let calls = 0
  const server = Bun.serve({
    hostname: '127.0.0.1',
    port: 0,
    async fetch(incoming) {
      if (incoming.method !== 'POST') return Response.json({ object: 'list', data: [] })
      const request = MODEL_REQUEST.parse(await incoming.json())
      // A session's title is asked for with one tool, an agent's turn with many
      if (request.tools.length < 2) return streamed({ text: 'Greeting' }, 'title')
      replies ??= repliesTo(request)
      const reply = replies[calls] ?? { text: 'Done.' }
      calls += 1
      return streamed(reply, `call_${calls}`)
    },
  })
  const config = `
[model.stand-in]
model = "stand-in"
base_url = "${server.url.origin}/v1"
api_key = "unused"
api_backend = "chat_completions"
`
  const path = '.grok/config.toml'
  const files = { ...grok.home.files, [path]: `${grok.home.files[path] ?? ''}${config}` }
  return {
    harness: {
      ...grok,
      models: { fast: 'stand-in', standard: 'stand-in', deep: 'stand-in' },
      home: { ...grok.home, files },
    },
    stop: () => server.stop(true),
  }
}
