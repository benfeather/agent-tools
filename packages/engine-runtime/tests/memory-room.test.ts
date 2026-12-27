import { expect, it } from 'vitest'

import { gib } from '../src/index.ts'
import { assertMemoryRoom, thisMachine } from '../src/memory-floor.ts'

const floor = { floorGB: 4, setting: 'BLENDER_CLI_MEMORY_FLOOR_GB', advice: 'close the editor.' }

it('a check holding engine slots under the floor fails LOW_MEMORY at once, retryable, naming what to stop', () => {
  const short = { ...thisMachine, available: () => gib }
  expect(() => {
    assertMemoryRoom(floor, short)
  }).toThrow(
    expect.objectContaining({
      code: 'LOW_MEMORY',
      retryable: true,
      message: expect.stringContaining('close the editor.'),
    }),
  )
})
