// A post-import script changed since the last import makes import reimport the sources that use it,
// however it changed: Godot itself keys a reimport on the source and its .import params only.
import { readFileSync, renameSync } from 'node:fs'
import { join } from 'node:path'

import { afterEach, expect, it } from 'vitest'

import { importProject } from '../../src/engine/godot.ts'
import { changedDependencies } from '../../src/import/import-dependencies.ts'
import { planImport } from '../../src/import/run.ts'
import { cacheEntry } from '../../src/import/import-output.ts'
import { rootContext } from '../support/admissions.ts'
import {
  importContext as contextOf,
  postImportCheckout,
  postImportScript as script,
} from '../support/post-import-fixture.ts'
import { inIsolation, testLimitMs } from '../support/fixtures.ts'

const cleanup: (() => void)[] = []
afterEach(() => {
  for (const close of cleanup.splice(0).toReversed()) close()
})
const onClose = (close: () => void) => {
  cleanup.push(close)
}
const checkout = () => postImportCheckout(onClose)
const importContext = (f: Readonly<ReturnType<typeof checkout>>) => contextOf(f, onClose)

it("a warm cache's import plan reimports the sources of a changed script, and no others", () => {
  const f = checkout()
  const { assets, scripts } = planImport(rootContext(f.ws), f.ws.root)
  expect(assets.toSorted()).toEqual(['art/idle.fbx', 'walk.fbx'])
  expect(scripts.map((change) => change.script)).toEqual([script])
})

inIsolation(
  'import reports the sources it reimported for a changed script, until the script changes again',
  async () => {
    const f = checkout()
    const ctx = importContext(f)
    const first = await importProject(ctx)
    expect(first).toMatchObject({
      postImportScripts: [
        { script, sources: expect.arrayContaining(['walk.fbx', 'art/idle.fbx']) as unknown },
      ],
    })
    expect(await importProject(ctx)).not.toHaveProperty('postImportScripts')
    f.write('legs_import.gd', 'extends EditorScenePostImport\n# keeps the legs\n')
    expect(changedDependencies(f.ws).map((change) => change.file)).toEqual([script])
    expect(await importProject(ctx)).toHaveProperty('postImportScripts')
    expect(changedDependencies(f.ws)).toEqual([])
  },
  testLimitMs,
)

inIsolation(
  'a source that missed an import through a changed script is reimported when it returns',
  async () => {
    const f = checkout()
    const ctx = importContext(f)
    await importProject(ctx)
    const [art, away] = [join(f.ws.root, 'art'), join(f.ws.root, '.tmp/art')]
    renameSync(art, away)
    f.write('legs_import.gd', 'extends EditorScenePostImport\n# keeps the legs\n')
    await importProject(ctx)
    renameSync(away, art)
    expect(await importProject(ctx)).toMatchObject({
      postImportScripts: [{ script, sources: ['art/idle.fbx'] }],
    })
    expect(await importProject(ctx)).not.toHaveProperty('postImportScripts')
  },
  testLimitMs,
)

inIsolation(
  "an import Godot made since the last one isn't taken for the recorded script's",
  async () => {
    const f = checkout()
    const ctx = importContext(f)
    await importProject(ctx)
    const entry = cacheEntry('walk.fbx')
    const made = readFileSync(join(f.ws.root, entry), 'utf8')
    f.write(entry, made.replace('dest_md5="0"', 'dest_md5="1"'))
    expect(changedDependencies(f.ws)).toEqual([
      { kind: 'script', file: script, sources: ['walk.fbx'] },
    ])
  },
  testLimitMs,
)
