import { expect, it } from 'vitest'

import { parseOptions } from '../src/parse-options.ts'

// Ignored, either would lint the default folder and could pass.
it.each([[['--skils', 'a']], [['skills']]])('refuses %j as misuse', (args) => {
  expect(() => parseOptions(args)).toThrow(expect.objectContaining({ reason: 'bad-usage' }))
})
