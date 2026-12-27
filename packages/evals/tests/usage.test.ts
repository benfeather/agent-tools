import { describe, expect, it } from 'vitest'

import { HARNESSES } from '../src/harnesses/all.ts'
import { USAGE } from '../src/usage.ts'

describe('the usage text', () => {
  it.each([...HARNESSES.keys()])('says who grades %s runs', (name) => {
    expect(USAGE).toContain(`${name} runs are graded by`)
  })
})
