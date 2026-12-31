/** A server that answers for a model's API, and what it was asked. */
export interface StandIn {
  readonly url: string
  /** Each model call's body, in order. */
  readonly bodies: readonly string[]
  readonly stop: () => Promise<void>
}

/** An event of a streamed answer. */
interface StreamEvent {
  readonly type: string
  readonly [field: string]: unknown
}

/** How long it takes to answer: far quicker than a model or a watched log is read, so a limit that rests on timing fails. */
const ANSWER_MS = 5

/**
 * What Codex says beside the command it asks for.
 *
 * @param call - Which call it answers.
 * @returns The text.
 */
export function sayingOf(call: number): string {
  return `Saying ${call}.`
}

/**
 * Claude's answer: run one more command.
 *
 * @param call - Which call it answers.
 * @returns Its events.
 */
function claudeAnswer(call: number): StreamEvent[] {
  const usage = { input_tokens: 10, output_tokens: 1 }
  const message = { id: `msg_${call}`, type: 'message', role: 'assistant', model: 'stand-in' }
  const block = { type: 'tool_use', id: `toolu_${call}`, name: 'Bash', input: {} }
  const input = JSON.stringify({ command: `echo call ${call}`, description: 'Say which call' })
  const delta = { type: 'input_json_delta', partial_json: input }
  return [
    { type: 'message_start', message: { ...message, content: [], stop_reason: null, usage } },
    { type: 'content_block_start', index: 0, content_block: block },
    { type: 'content_block_delta', index: 0, delta },
    { type: 'content_block_stop', index: 0 },
    { type: 'message_delta', delta: { stop_reason: 'tool_use' }, usage },
    { type: 'message_stop' },
  ]
}

/**
 * Codex's answer: say something, and run one more command, through its code tool.
 *
 * @param call - Which call it answers.
 * @returns Its events.
 */
function codexAnswer(call: number): StreamEvent[] {
  const id = `resp_${call}`
  const said = {
    type: 'message',
    id: `msg_${call}`,
    role: 'assistant',
    status: 'completed',
    content: [{ type: 'output_text', text: sayingOf(call), annotations: [] }],
  }
  const item = {
    type: 'custom_tool_call',
    id: `ctc_${call}`,
    call_id: `call_${call}`,
    namespace: 'functions',
    name: 'exec',
    input: `text((await tools.exec_command({ cmd: 'echo call ${call}' })).output)`,
    status: 'completed',
  }
  const usage = {
    input_tokens: 10,
    input_tokens_details: { cached_tokens: 0 },
    output_tokens: 1,
    output_tokens_details: { reasoning_tokens: 0 },
    total_tokens: 11,
  }
  return [
    { type: 'response.created', response: { id } },
    { type: 'response.output_item.done', output_index: 0, item: said },
    { type: 'response.output_item.done', output_index: 1, item },
    { type: 'response.completed', response: { id, output: [said, item], usage } },
  ]
}

/**
 * Starts a server that answers every model call, Claude's or Codex's, by asking for one more
 * command, so an agent on it never finishes by itself.
 *
 * @returns The server.
 */
export function standInApi(): StandIn {
  const bodies: string[] = []
  const server = Bun.serve({
    port: 0,
    fetch: async (request) => {
      const { pathname } = new URL(request.url)
      const answer = pathname.endsWith('/messages')
        ? claudeAnswer
        : pathname.endsWith('/responses')
          ? codexAnswer
          : undefined
      if (answer === undefined || request.method !== 'POST') {
        return new Response('{}', { status: 404 })
      }
      bodies.push(await request.text())
      await Bun.sleep(ANSWER_MS)
      const events = answer(bodies.length).map(
        (event) => `event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`,
      )
      return new Response(events.join(''), { headers: { 'content-type': 'text/event-stream' } })
    },
  })
  return { url: `http://127.0.0.1:${server.port}`, bodies, stop: () => server.stop(true) }
}
