// scene inspect, rig, trace and shot on the real engine, in this process: what each reports of a
// small scene. The dev shell, where CI's engine-tests job runs, gives the engine and Xvfb.
import { existsSync } from 'node:fs'

import { expect } from 'vitest'
import { z } from 'zod'

import { execute, operations } from '../../src/core/operations.ts'
import { loadOperations } from '../../src/registry.ts'
import {
  drawnRender,
  useFixtures,
  withGodot,
  withDrawing,
  testLimitMs,
} from '../support/fixtures.ts'

await loadOperations()

const fixtures = useFixtures()

// A root that moves 4 px a frame, and a timer whose timeout it connects to.
const mover = `extends Node2D
func _process(_delta: float) -> void:
\tposition.x += 4.0
func _on_timeout() -> void:
\tpass
`
const scene = `[gd_scene load_steps=2 format=3]

[ext_resource type="Script" path="res://mover.gd" id="1"]

[node name="Mover" type="Node2D"]
script = ExtResource("1")

[node name="Timer" type="Timer" parent="."]

[connection signal="timeout" from="Timer" to="." method="_on_timeout"]
`

const project = () =>
  fixtures({
    'project.godot': 'config_version=5\n',
    'mover.gd': mover,
    'main.tscn': scene,
  })

/**
 * The text an operation prints for its data.
 * @param name - The name.
 * @param data - The data.
 * @returns The text an operation prints for its data.
 */
const text = (name: string, data: unknown) => operations.get(name)?.text?.(data) ?? ''

withGodot(
  "scene inspect lists a scene's nodes and its connections",
  async () => {
    const f = project()
    const main = await execute('scene inspect', { scene: 'main.tscn' }, f.ws.root)
    expect(main.error).toBeNull()
    expect(main.data).toMatchObject({ nodes: 2, connections: [expect.stringContaining('timeout')] })
    expect(text('scene inspect', main.data)).toContain('connections (1):')
  },
  testLimitMs,
)

withGodot(
  "scene rig reports a skeleton's bones under their parents, each at its rest pose",
  async () => {
    const rig = await Bun.file(new URL('./fixtures/sample-rig.tscn', import.meta.url)).text()
    const f = fixtures({ 'project.godot': 'config_version=5\n', 'rig.tscn': rig })
    const result = await execute('scene rig', { scene: 'rig.tscn' }, f.ws.root)
    expect(result.error).toBeNull()
    expect(result.data).toMatchObject({
      skeletons: [
        {
          path: 'Skeleton3D',
          bones: [
            { name: 'Root', parent: '', depth: 0, global: [0, 0, 0] },
            { name: 'Upper', parent: 'Root', depth: 1, global: [0, 1, 0] },
            { name: 'Lower', parent: 'Upper', depth: 2, origin: [0, 1, 0], global: [0, 2, 0] },
          ],
        },
      ],
    })
  },
  testLimitMs,
)

withGodot(
  "scene trace records a channel's steps each physics tick at a fixed rate",
  async () => {
    const f = project()
    const channel = ['.:position:x']
    const asked = { scene: 'main.tscn', channel, frames: 8, physics: true, fixedFps: 30 }
    const result = await execute('scene trace', asked, f.ws.root)
    expect(result.error).toBeNull()
    expect(text('scene trace', result.data)).toContain('position:x')
  },
  testLimitMs,
)

withDrawing(
  'scene shot saves a picture of the size asked for, and tiles its shots into a sheet',
  async () => {
    const f = project()
    const result = await execute(
      'scene shot',
      { scene: 'main.tscn', sheet: true, resolution: '640x360', render: drawnRender },
      f.ws.root,
    )
    expect(result.error).toBeNull()
    const data = z.looseObject({ shots: z.array(z.string()), sheet: z.string() }).parse(result.data)
    expect(data.shots).toEqual([expect.stringContaining('640x360')])
    expect(existsSync(data.sheet)).toBe(true)
  },
  testLimitMs,
)
