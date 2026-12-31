import type { Transcript } from '../transcript.ts'
import { parseClaudeTranscript } from './claude-transcript.ts'

/** Grok's tools that can name a skill's file without opening it, by the names the activation log knows. */
const TOOL_NAMES: ReadonlyMap<string, string> = new Map([
  ['glob', 'Glob'],
  ['write', 'Write'],
  ['search_replace', 'Edit'],
])

/**
 * Reads Grok Build's `--output-format streaming-messages-json` transcript, which has the shape of
 * Claude Code's. It differs in two ways: a cost Grok doesn't know is written as 0, so 0 reads as
 * none reported, and the init event renames skills and leaves some out, so it isn't taken as what
 * the agent saw.
 *
 * @param text - The transcript.
 * @param skillsRoot - Where the condition's skills sit.
 * @returns What it says happened.
 */
export function parseGrokTranscript(text: string, skillsRoot: string): Transcript {
  const { costUsd, toolCalls, ...rest } = parseClaudeTranscript(text, skillsRoot)
  return {
    ...rest,
    costUsd: costUsd === 0 ? null : costUsd,
    visibleSkills: null,
    toolCalls: toolCalls.map(({ tool, text: input }) => ({
      tool: TOOL_NAMES.get(tool) ?? tool,
      text: input,
    })),
  }
}
