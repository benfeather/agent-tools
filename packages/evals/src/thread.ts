import { readFile } from 'node:fs/promises'
import { join } from 'node:path'

import { z } from 'zod'

import { passOver } from './pass-over.ts'

/** One step of the thread a decision case starts from. */
export type ThreadStep =
  | { readonly user: string }
  | { readonly assistant: string }
  | {
      /** A shell command the agent ran. */
      readonly ran: string
      /** What it printed, as the agent saw it. */
      readonly output: string
    }

/** What was said and done before the prompt, oldest first. */
export type Thread = readonly ThreadStep[]

const TEXT = z.string().min(1)

/** A thread as `thread.json` holds it: it opens with the user, and the agent speaks last before the prompt. */
const THREAD_SCHEMA = z
  .array(
    z.union([
      z.strictObject({ user: TEXT }),
      z.strictObject({ assistant: TEXT }),
      z.strictObject({ ran: TEXT, output: z.string() }),
    ]),
  )
  .min(2)
  .refine(([first]) => first !== undefined && 'user' in first, 'a thread opens with the user')
  .refine((steps) => 'assistant' in (steps.at(-1) ?? {}), 'the agent speaks last before the prompt')

/**
 * Reads the thread a fixture starts from.
 *
 * @param root - The fixture folder.
 * @returns The thread, or undefined when it ships none.
 */
export async function readThread(root: string): Promise<Thread | undefined> {
  const text = await readFile(join(root, 'thread.json'), 'utf8').catch((error: unknown) => {
    passOver(error, 'ENOENT')
    return undefined
  })
  return text === undefined ? undefined : THREAD_SCHEMA.parse(JSON.parse(text))
}

/**
 * Writes a thread out for a reader, such as a grader.
 *
 * @param thread - The thread.
 * @returns Each step, labelled by who made it.
 */
export function threadText(thread: Thread): string {
  return thread
    .map((step) => {
      if ('user' in step) return `User: ${step.user}`
      if ('assistant' in step) return `Agent: ${step.assistant}`
      return `Agent ran: ${step.ran}\n${step.output.trimEnd()}`
    })
    .join('\n\n')
}
