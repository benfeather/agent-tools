import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { afterEach, expect, it } from 'vitest'

import { execute } from '../../src/core/operations.ts'
import { loadOperations } from '../../src/registry.ts'
import { lateJoinerRisk } from '../../src/scenario/recipes.ts'
import { removeWork, work } from '../support/scenario-work.ts'

await loadOperations()

afterEach(() => {
  removeWork()
})

it('a late-joiner recipe risks a deadlock only when fewer join early than the host awaits', () => {
  const recipe = work('', {}).recipe
  const late = { ...recipe, late: 'Scenario: ready', args: ['--auto-start'] }
  expect(lateJoinerRisk(late, '--peers')).toMatch(/--peers 1/u)
  expect(lateJoinerRisk({ ...late, args: ['--auto-start', '--peers', '0'] }, '--peers')).toBeNull()
  expect(lateJoinerRisk({ ...late, early: 1 }, '--peers')).toBeNull()
  expect(lateJoinerRisk({ ...late, early: 1, args: ['--peers', '2'] }, '--peers')).not.toBeNull()
  expect(lateJoinerRisk(recipe, '--peers')).toBeNull()
  expect(lateJoinerRisk({ ...late, alone: true }, '--peers')).toBeNull()
})

it('a recipe that misses a field fails SCENARIO_INVALID naming its entry and field', async () => {
  const root = mkdtempSync(join(tmpdir(), 'recipes-'))
  try {
    writeFileSync(join(root, 'project.godot'), 'config_version=5\n')
    writeFileSync(
      join(root, 'godot-cli.json'),
      JSON.stringify({ scenarios: { manifest: 'recipes.json', runner: 'driver.gd' } }),
    )
    writeFileSync(join(root, 'recipes.json'), JSON.stringify({ broken: { args: [] } }))
    const listed = await execute('scenario list', {}, root)
    expect(listed.error?.code).toBe('SCENARIO_INVALID')
    expect(listed.error?.message).toContain('recipes.json has entries')
    expect(listed.error?.message).toContain('broken.script: missing (a string)')
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})
