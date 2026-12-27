import { expect, it } from 'vitest'

import { parseStamp } from '../src/beat-stamp.ts'

it('a stamp is read from its text, and none from a bare touch or a torn write', () => {
  expect(parseStamp('{"boot":"b","monotonicMs":5}')).toEqual({ boot: 'b', monotonicMs: 5 })
  expect(parseStamp('null')).toBeUndefined()
  expect(parseStamp('{"boot":"b"}')).toBeUndefined()
  expect(parseStamp('{"bo')).toBeUndefined()
})
