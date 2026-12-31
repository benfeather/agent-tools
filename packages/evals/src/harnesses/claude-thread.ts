import type { ThreadReplay } from '../harness.ts'
import type { ThreadStep } from '../thread.ts'

/** The replayed session's id, which only has to be a UUID: a sandbox holds no other session. */
const SESSION = '5e551011-0000-4000-8000-000000000001'

/** A message of the model API, as Claude Code saves it. */
type Message = Readonly<{ role: 'user' | 'assistant'; content: unknown }>

/**
 * Turns a step into the messages Claude Code would have saved for it: a command is a Bash call
 * and its result.
 *
 * @param step - The step.
 * @param place - Its place in the thread, which names its call.
 * @returns The messages.
 */
function messagesOf(step: ThreadStep, place: number): Message[] {
  if ('user' in step) return [{ role: 'user', content: step.user }]
  if ('assistant' in step) {
    return [{ role: 'assistant', content: [{ type: 'text', text: step.assistant }] }]
  }
  const id = `toolu_thread${place}`
  const { ran: command, output: content } = step
  return [
    { role: 'assistant', content: [{ type: 'tool_use', id, name: 'Bash', input: { command } }] },
    { role: 'user', content: [{ type: 'tool_result', tool_use_id: id, content }] },
  ]
}

/**
 * Names a message, as each points to the one before it.
 *
 * @param place - Its place in the session.
 * @returns A UUID.
 */
function uuidAt(place: number): string {
  return `5e551011-0000-4000-8001-${String(place).padStart(12, '0')}`
}

/** Gives Claude Code a thread as a session it saved in the agent's folder, for `--resume`. */
export const claudeReplay: ThreadReplay = {
  files: (thread, { cwd, model }) => {
    const lines = thread
      .flatMap((step, place) => messagesOf(step, place))
      .map((message, place) => {
        const id = `msg_thread${place}`
        const usage = { input_tokens: 0, output_tokens: 0 }
        return JSON.stringify({
          type: message.role,
          uuid: uuidAt(place),
          parentUuid: place === 0 ? null : uuidAt(place - 1),
          sessionId: SESSION,
          cwd,
          isSidechain: false,
          timestamp: '2026-01-01T00:00:00.000Z',
          message:
            message.role === 'user' ? message : { id, type: 'message', model, usage, ...message },
        })
      })
    // Claude Code names a folder's sessions after it, with a hyphen for all but letters and digits
    const folder = cwd.replaceAll(/[^a-zA-Z0-9]/gu, '-')
    return { [`.claude/projects/${folder}/${SESSION}.jsonl`]: `${lines.join('\n')}\n` }
  },
  args: ['--resume', SESSION],
}
