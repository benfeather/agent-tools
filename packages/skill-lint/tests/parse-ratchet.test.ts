import { expect, it } from 'vitest'

import { parseRatchet } from '../src/parse-ratchet.ts'

it.each(['{', '{"audit-md": {"no-such-rule": []}}'])('rejects %s as a bad ratchet', (text) => {
  expect(() => parseRatchet(text)).toThrow(expect.objectContaining({ reason: 'bad-ratchet' }))
})
