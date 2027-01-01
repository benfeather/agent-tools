// On the real engine: editing a file a .glsl includes has a run reimport the shader, which Godot's own
// staleness check never would, so the run would dispatch the old one with no error.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { expect } from 'vitest'

import { execute } from '../../src/core/operations.ts'
import { cacheEntry } from '../../src/import/import-output.ts'
import { importReadiness } from '../../src/import/state.ts'
import { loadOperations } from '../../src/registry.ts'
import { testLimitMs, useFixtures, withGodot } from '../support/fixtures.ts'

await loadOperations()

const fixtures = useFixtures()

const compute = (include: string) =>
  [
    '#[compute]',
    '#version 450',
    'layout(local_size_x = 1) in;',
    'layout(set = 0, binding = 0, std430) buffer Result { float value; } result;',
    `#include "${include}"`,
    'void main() { result.value = FACTOR; }',
    '',
  ].join('\n')

const factor = (value: string) => `#define FACTOR ${value}\n`

const shaders = ['shaders/relative.glsl', 'shaders/absolute.glsl', 'shaders/other.glsl']

const project = {
  'project.godot': 'config_version=5\n',
  'shaders/relative.glsl': compute('../lib/factor.gdshaderinc'),
  'shaders/absolute.glsl': compute('res://lib/factor.gdshaderinc'),
  'shaders/other.glsl': compute('other.gdshaderinc'),
  'lib/factor.gdshaderinc': factor('1.25'),
  'shaders/other.gdshaderinc': factor('2.5'),
}

withGodot(
  'an edited include reimports the .glsl files that include it, and no others',
  async () => {
    const f = fixtures(project)
    // The .md5 entry holds the hash of the compiled shader.
    const imports = () =>
      shaders.map((source) => readFileSync(join(f.ws.root, cacheEntry(source)), 'utf8'))
    expect((await execute('import', {}, f.ws.root)).error).toBeNull()
    expect(importReadiness(f.ws)).toEqual({ ready: true })
    const [relative, absolute, other] = imports()

    f.write('lib/factor.gdshaderinc', factor('7.75'))
    expect(importReadiness(f.ws)).toMatchObject({
      ready: false,
      staleAssets: expect.arrayContaining(shaders.slice(0, 2)) as unknown,
      shaderIncludes: ['res://lib/factor.gdshaderinc'],
    })
    expect((await execute('import', {}, f.ws.root)).error).toBeNull()
    const after = imports()
    expect(after[0]).not.toBe(relative)
    expect(after[1]).not.toBe(absolute)
    expect(after[2]).toBe(other)
    expect(importReadiness(f.ws)).toEqual({ ready: true })
  },
  testLimitMs,
)
