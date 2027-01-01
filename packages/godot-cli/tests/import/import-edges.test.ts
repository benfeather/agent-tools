// Import's edges: an error logged last, a post-import script that's gone.
import { expect, it } from 'vitest'

import { readImportLog } from '../../src/import/log.ts'
import { planDependencies } from '../../src/import/import-dependencies.ts'
import { useFixtures } from '../support/fixtures.ts'

const setup = useFixtures()

it('an error whose location is the last line of the log keeps its location', () => {
  const log = readImportLog(
    'ERROR: Cannot load res://art/a.png.\n   at: load (res://tools/import.gd:12)',
    [],
  )
  expect(log.errors).toEqual([
    expect.objectContaining({
      files: expect.arrayContaining(['res://tools/import.gd:12']) as unknown,
    }),
  ])
})

it('a post-import script that is gone is reimported every time', () => {
  const f = setup({
    'art/a.glb': 'glb',
    'art/a.glb.import': '[params]\nimport_script/path="res://tools/missing.gd"\n',
  })
  const plan = planDependencies(f.ws, f.ws.root)
  expect(plan.recording).toEqual([
    { kind: 'script', file: 'res://tools/missing.gd', sources: ['art/a.glb'] },
  ])
})
