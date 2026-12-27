import { describe, expect, it } from 'vitest'

import { parseOptions } from '../src/parse-options.ts'

describe('parseOptions', () => {
  it('reads every flag', () => {
    const args = ['--skills', 'a', '--ratchet', 'b.json', '--spec-only', '--write-ratchet']
    expect(parseOptions(args)).toEqual({
      skills: 'a',
      ratchet: 'b.json',
      specOnly: true,
      writeRatchet: true,
      help: false,
    })
  })

  it.each([['--skils', 'a'], ['--skills'], ['skills']])('refuses %s %s as misuse', (...args) => {
    expect(() => parseOptions(args)).toThrow(expect.objectContaining({ reason: 'bad-usage' }))
  })
})
