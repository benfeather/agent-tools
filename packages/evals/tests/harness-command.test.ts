import { describe, expect, it } from 'vitest'

import type { Harness } from '../src/harness.ts'
import { claude } from '../src/harnesses/claude.ts'
import { codex } from '../src/harnesses/codex.ts'
import { grok } from '../src/harnesses/grok.ts'

describe.each<Harness>([claude, codex, grok])('$name.command', (harness) => {
  const request = { prompt: 'Fix greet.sh.', model: 'model-x', effort: 'high' } as const
  const command = harness.command(request)

  it('runs the requested model at the requested effort', () => {
    expect(command).toContain('model-x')
    expect(command.some((arg) => arg.includes('high'))).toBe(true)
  })

  it('leaves the prompt to standard input, since Linux refuses a large argument', () => {
    expect(command).not.toContain(request.prompt)
  })
})
