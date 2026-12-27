// The paths calls name.
import { expect, it } from 'vitest'

import { callTargets } from '../../src/mcp/call-targets.ts'

it('only res:// strings, however nested, are paths a call names', () => {
  const calls = [
    {
      name: 'x',
      arguments: { file: 'res://a.gd', note: 'plain', n: 3, list: [null, { deep: 'res://b/' }] },
    },
  ]
  expect(callTargets(calls)).toEqual(['a.gd', 'b'])
})
