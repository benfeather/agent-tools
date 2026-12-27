// Godot's embedded mode, which draws a run on macOS with no window: what each version needs for it.
import { expect, it } from 'vitest'

import { embeddedArgs } from '../../src/engine/mac-embedded.ts'

it('Godot 4.8 is given the window and editor its embedded mode asks for, and an older one not', () => {
  const older = embeddedArgs('4.7.2')
  expect(older).not.toContain('--wid')
  expect(embeddedArgs('4.8.0')).toEqual(older.concat('--wid', '1', '--editor-pid', '1'))
})
