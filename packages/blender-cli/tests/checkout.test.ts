// Where a run keeps its state: its checkout's .tmp/blender-cli.
import { join } from 'node:path'

import { repo } from '@agent-tools/engine-runtime/testing'
import { expect, it } from 'vitest'

import { checkout } from '../src/checkout.ts'

it("keeps a checkout's state in its .tmp/blender-cli, from any folder inside it", () => {
  const r = repo({ 'scenes/a.txt': '' })
  const ws = checkout(join(r.ws.root, 'scenes'))
  expect(ws).toMatchObject({ root: r.ws.root, state: join(r.ws.root, '.tmp', 'blender-cli') })
})
