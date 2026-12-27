// An editor route that needs the extension is refused before it reaches the editor, naming the fix.
import { ownEnv } from '@agent-tools/engine-runtime'
import { expect, it } from 'vitest'

import { operations } from '../../src/core/operations.ts'
import type { Call } from '../../src/mcp/mcp.ts'
import { loadOperations } from '../../src/registry.ts'
import { defined, useFixtures } from '../support/fixtures.ts'

await loadOperations()

const make = useFixtures()

const write: Call = {
  name: 'resource_write',
  arguments: { file_path: 'res://tuning.tres', properties: { speed: 4 } },
}

const clear: Call = {
  name: 'node_set_property',
  arguments: { node_path: 'Player', property: 'stream', value: null },
}

it.each([write, clear])(
  'mcp call $name, which needs the extension, is SETUP_REQUIRED and writes nothing',
  async (asked) => {
    const { ws } = make({ 'tuning.tres': '[gd_resource format=3]\n' })
    const ctx = { ws, env: ownEnv(), signal: new AbortController().signal }
    const call = defined(operations.get('mcp call')).handler(ctx, { calls: [asked] })
    await expect(call).rejects.toMatchObject({ code: 'SETUP_REQUIRED' })
    await expect(call).rejects.toThrow('`godot-cli mcp addon --extension-only`')
    expect(
      Bun.spawnSync(['git', 'status', '--porcelain'], { cwd: ws.root }).stdout.toString(),
    ).toBe('')
  },
)
