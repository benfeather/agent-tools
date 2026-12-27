// The folders a batch's shots go in under --out: one a scenario, named apart however they clash.
import { expect, it } from 'vitest'

import { shotFolderStems } from '../../src/scenario/shot-folder.ts'

it('scenarios whose names make the same folder are told apart', () => {
  const names = ['a/walk.gd', 'b/walk.gd', 'c/walk.gd', 'walk-fast']
  const stems = shotFolderStems({ out: '.tmp/shots', repeat: 1 }, names)
  expect(new Set(stems.values()).size).toBe(names.length)
})
