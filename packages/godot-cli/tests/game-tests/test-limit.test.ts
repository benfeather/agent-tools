// The wall-time cap of a whole GUT run: it grows with the run's test files.
import { expect, it } from 'vitest'

import { testLimit } from '../../src/game-tests/run.ts'

it('the whole run cap grows with its test files, unless CHECK_TEST_LIMIT sets it', () => {
  expect(testLimit(1, {})).toBeGreaterThan(0)
  expect(testLimit(91, {})).toBeGreaterThan(testLimit(1, {}))
  expect(testLimit(91, { CHECK_TEST_LIMIT: '5' })).toBe(5)
})
