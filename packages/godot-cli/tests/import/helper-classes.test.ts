// Engine runs mount gd/ as res://godot_cli_tools/, and import copies the private project's .godot
// back into the checkout. Any helper Godot's scan finds under the mount would land in the
// checkout's caches, naming a file the checkout lacks: a class_name in the global class cache
// (#172), every script in the UID and filesystem caches (#174). A .gdignore keeps a folder out of
// the scan, while -s and preload still load its scripts by path.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { expect } from 'vitest'

import { execute } from '../../src/core/operations.ts'
import { loadOperations } from '../../src/registry.ts'
import { useFixtures, withGodot } from '../support/fixtures.ts'

await loadOperations()

const fixtures = useFixtures()

withGodot("an import leaves the helpers out of the checkout's caches", async () => {
  const f = fixtures({
    'project.godot': 'config_version=5\n',
    'own.gd': 'class_name OwnClass\nextends RefCounted\n',
  })
  const result = await execute('import', {}, f.ws.root)
  expect(result.error).toBeNull()
  const cache = readFileSync(join(f.ws.root, '.godot/global_script_class_cache.cfg'), 'utf8')
  expect(cache).toContain('res://own.gd')
  expect(cache).not.toContain('res://godot_cli_tools/')
  // The UID cache is binary, holding each path as plain UTF-8, and the filesystem cache lists the
  // mount's folder apart from its files: match the bare folder name in both.
  const caches = ['.godot/uid_cache.bin', '.godot/editor/filesystem_cache10']
  const naming = (name: string) =>
    caches.filter((path) => readFileSync(join(f.ws.root, path), 'latin1').includes(name))
  expect(naming('own.gd')).toEqual(caches)
  expect(naming('godot_cli_tools')).toEqual([])
})
