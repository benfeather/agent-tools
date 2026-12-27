import { expect, it } from 'vitest'

import { sleptMs } from '../src/slept-ms.ts'

it.skipIf(process.platform !== 'linux')(
  "the machine's sleep since boot reads from its clocks on Linux",
  () => {
    expect(sleptMs()).toBeGreaterThanOrEqual(0)
  },
)
