// test --test over files that declare no test function at all.
import { expect, it } from 'vitest'

import { chosenTests } from '../../src/game-tests/test-functions.ts'
import { useFixtures } from '../support/fixtures.ts'

const setup = useFixtures()

/**
 * A GUT test file declaring `functions`.
 * @param functions - The functions.
 * @returns A GUT test file declaring `functions`.
 */
const testFile = (functions: readonly string[]) =>
  `extends GutTest\n${functions.map((name) => `\nfunc ${name}():\n\tpass\n`).join('')}`

it('refuses a name when the files have no test functions', () => {
  const f = setup({ 'tests/a_test.gd': testFile([]) })
  expect(() => chosenTests(f.ws, ['tests/a_test.gd'], { testFunction: 'one' })).toThrow(
    expect.objectContaining({ code: 'NO_TESTS' }),
  )
})
