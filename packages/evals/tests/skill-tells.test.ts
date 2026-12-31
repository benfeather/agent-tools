import { describe, expect, it } from 'vitest'

import { commandTells } from '../src/skill-tells.ts'

describe('commandTells', () => {
  it.each(['.claude', '.codex', '.agents', '.grok', '.cursor'])(
    'hides from the grader a command that reads the agent’s own %s folder',
    (folder) => {
      expect(commandTells([])(`cat ~/${folder}/notes.md`)).toBe(true)
    },
  )

  it('leaves a command that reads the task’s files', () => {
    expect(commandTells([])('cat src/cursor.ts')).toBe(false)
  })
})
