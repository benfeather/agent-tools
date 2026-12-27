import { expect, it } from 'vitest'

import { parseGlossary } from '../src/parse-glossary.ts'

it('reads each defined term, not a bold word in a definition or an avoided one', () => {
  const text =
    '# Terms\n\n**Run**:\nA **Harness** session, start to end.\n_Avoid_: Job\n\n**North star**:\nThe one metric.\n'
  expect(parseGlossary(text)).toEqual(['Run', 'North star'])
})
