import { join } from 'node:path'

import { expect, it } from 'vitest'

import { startDisplay } from '../src/gui-display.ts'
import { fakeBlender, scratch, withFakes } from './fake.ts'

it('fails DISPLAY_UNAVAILABLE when Xvfb names none in time', async () => {
  const env = withFakes(fakeBlender(), { FAKE_XVFB: 'hang' })
  await expect(startDisplay(env, join(scratch(), 'xvfb.log'), 50)).rejects.toMatchObject({
    code: 'DISPLAY_UNAVAILABLE',
  })
})
