import { readFile } from 'node:fs/promises'
import { join } from 'node:path'

import { describe, expect, it } from 'vitest'

import { activationLog } from '../src/activation-log.ts'
import type { ExecResult } from '../src/exec.ts'
import { grok } from '../src/harnesses/grok.ts'
import { grokSkillsListing } from '../src/harnesses/grok-skills.ts'
import type { Transcript } from '../src/transcript.ts'

const HOME = '/sandbox/home'

const { skillsDir } = grok.home

/** A run of Grok Build 2.0.31 on the stand-in model (`scripts/probe-grok.ts`). */
const RECORDED = join(import.meta.dirname, 'transcripts', 'grok.jsonl')

/**
 * Parses a transcript as a run's.
 *
 * @param text - The transcript.
 * @returns What it says happened.
 */
function parse(text: string): Transcript {
  return grok.parseTranscript(text, join(HOME, skillsDir))
}

/**
 * A transcript in which the agent calls one tool.
 *
 * @param name - The tool.
 * @param input - What it was called with.
 * @returns The transcript.
 */
function calling(name: string, input: object): string {
  const content = [{ type: 'tool_use', id: 'call_1', name, input }]
  return JSON.stringify({ type: 'assistant', message: { content } })
}

describe('grok.parseTranscript', () => {
  it('reads a recorded run’s turns and tokens, and its unknown cost as none reported', async () => {
    expect(parse(await readFile(RECORDED, 'utf8'))).toMatchObject({
      completed: true,
      turns: 3,
      tokens: { input: 1200, output: 60, cacheRead: 1800, cacheWrite: 0 },
      costUsd: null,
    })
  })

  it('keeps a cost Grok reported', async () => {
    const text = await readFile(RECORDED, 'utf8')
    expect(parse(text.replace('"total_cost_usd":0.0', '"total_cost_usd":0.0127')).costUsd).toBe(
      0.0127,
    )
  })

  it('logs the skill a recorded run opened', async () => {
    const { toolCalls } = parse(await readFile(RECORDED, 'utf8'))
    expect(activationLog(toolCalls, { home: HOME, skillsDir, skills: ['shell-style'] })).toEqual([
      { skill: 'shell-style', file: 'SKILL.md', tool: 'read_file' },
    ])
  })

  it.each([
    [
      'write',
      { file_path: '/repo/a.md', content: `See ${HOME}/${skillsDir}/shell-style/SKILL.md` },
    ],
    ['search_replace', { file_path: `${HOME}/${skillsDir}/shell-style/SKILL.md` }],
    ['glob', { target_directory: `${HOME}/${skillsDir}/shell-style/*.md` }],
  ])('logs no skill for a %s that only names its file', (tool, input) => {
    const { toolCalls } = parse(calling(tool, input))
    expect(toolCalls).toHaveLength(1)
    expect(activationLog(toolCalls, { home: HOME, skillsDir, skills: ['shell-style'] })).toEqual([])
  })
})

describe('grokSkillsListing.parse', () => {
  /**
   * A listing's result.
   *
   * @param stdout - What it printed.
   * @param exitCode - How it exited.
   * @returns The result.
   */
  const listed = (stdout: string, exitCode = 0): ExecResult => ({ exitCode, stdout, stderr: '' })

  it('names a condition’s skill by its folder, since Grok renames one with a colon', () => {
    const skills = [
      {
        name: 'ours-verify',
        source: { type: 'user', path: '/h/.grok/skills/ours:verify/SKILL.md' },
      },
      { name: 'docx', source: { type: 'bundled', path: '/h/.grok/bundled/skills/docx/SKILL.md' } },
    ]
    const report = listed(JSON.stringify({ skills }))
    expect(grokSkillsListing.parse(report)).toEqual(['ours:verify', 'docx'])
  })

  it.each([
    ['a failed command', listed('{"skills":[]}', 1)],
    ['no report', listed('')],
  ])('refuses %s rather than list no skills', (_case, result) => {
    expect(() => grokSkillsListing.parse(result)).toThrow(
      expect.objectContaining({ reason: 'command-failed' }),
    )
  })
})
