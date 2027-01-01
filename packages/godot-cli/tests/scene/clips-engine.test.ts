import { expect } from 'vitest'

import { execute } from '../../src/core/operations.ts'
import { loadOperations } from '../../src/registry.ts'
import { useFixtures, withGodot, testLimitMs } from '../support/fixtures.ts'

await loadOperations()

// The real engine runs gd/inspect_clips.gd headless, so this skips where no Godot is on PATH; the
// dev shell, where CI's engine-tests job runs, gives it one.
const fixtures = useFixtures()

// A clip whose Hips bone moves 2 m along X: no bone named, so the runner tries its root bones.
const walk = `[gd_resource type="Animation" format=3]

[resource]
length = 1.0
tracks/0/type = "position_3d"
tracks/0/imported = false
tracks/0/enabled = true
tracks/0/path = NodePath("Skeleton3D:Hips")
tracks/0/interp = 1
tracks/0/loop_wrap = true
tracks/0/keys = PackedFloat32Array(0, 1, 0, 0, 0, 1, 1, 2, 0, 0)
tracks/1/type = "rotation_3d"
tracks/1/path = NodePath("Skeleton3D:LeftFoot")
tracks/1/keys = PackedFloat32Array(0, 1, 0, 0, 0, 1, 0.5, 1, 0, 0, 0.70710678, 0.70710678, 1, 1, 0, 0, 0, -1)
tracks/2/type = "rotation_3d"
tracks/2/path = NodePath("Skeleton3D:RightFoot")
tracks/2/keys = PackedFloat32Array(0, 1, 0, 0, 0, 1, 1, 1, 0, 0, 0, -1)
`

withGodot(
  "scene clips finds a clip's root bone, measures its rotation whatever its keys' sign, and compares it with another clip",
  async () => {
    const f = fixtures({
      'project.godot': 'config_version=5\n',
      'walk.tres': walk,
      // The same clip, its Hips going 3 m further.
      'further.tres': walk.replace('1, 1, 2, 0, 0)', '1, 1, 5, 0, 0)'),
    })
    const input = { scene: 'walk.tres', bone: '{Left*,Right*}', diff: 'further.tres' }
    const result = await execute('scene clips', input, f.ws.root)
    expect(result.error).toBeNull()
    expect(result.data).toMatchObject({
      clips: [
        {
          root: { ground: 2 },
          trackList: [
            { path: 'Skeleton3D:LeftFoot', swingDegrees: 90 },
            { path: 'Skeleton3D:RightFoot', swingDegrees: 0 },
          ],
        },
      ],
      other: 'res://further.tres',
      diff: [
        {
          missing: false,
          onlyOurs: [],
          onlyTheirs: [],
          largest: [
            { track: expect.stringContaining('Hips') as unknown, max: 3, at: 1 },
            { track: expect.stringContaining('LeftFoot') as unknown, max: 0 },
            { track: expect.stringContaining('RightFoot') as unknown, max: 0 },
          ],
        },
      ],
    })
  },
  testLimitMs,
)

type Quat = [number, number, number, number]

// `q` turned on by `degrees` about its own X axis.
const turned = ([x, y, z, w]: Quat, degrees: number): Quat => {
  const s = Math.sin((degrees * Math.PI) / 360)
  const c = Math.cos((degrees * Math.PI) / 360)
  return [w * s + x * c, y * c + z * s, z * c - y * s, w * c - x * s]
}
const negated = ([x, y, z, w]: Quat): Quat => [-x, -y, -z, -w]

// Tilted about every axis: the engine's `angle_to` between such a rotation and itself isn't 0.
const from: Quat = [0.18257419, 0.36514837, 0.54772256, 0.73029674]
const to: Quat = [-0.63960215, 0.21320072, -0.42640143, 0.60302269]

const rotations = (tracks: Record<string, [Quat, Quat]>) =>
  `[gd_resource type="Animation" format=3]\n\n[resource]\nlength = 1.0\n` +
  Object.entries(tracks)
    .map(
      ([bone, [first, last]], i) =>
        `tracks/${i}/type = "rotation_3d"\ntracks/${i}/path = NodePath("Skeleton3D:${bone}")\n` +
        `tracks/${i}/keys = PackedFloat32Array(${[0, 1, ...first, 1, 1, ...last].join(', ')})\n`,
    )
    .join('')

withGodot(
  'scene clips --diff reports only real rotation changes, whatever the sign of the keys',
  async () => {
    const f = fixtures({
      'project.godot': 'config_version=5\n',
      'ours.tres': rotations({
        Same: [from, to],
        Flipped: [from, to],
        Small: [from, to],
        Half: [from, to],
      }),
      'theirs.tres': rotations({
        Same: [from, to],
        Flipped: [negated(from), negated(to)],
        Small: [turned(from, 0.01), turned(to, 0.01)],
        Half: [negated(turned(from, 180)), negated(turned(to, 180))],
      }),
    })
    const input = { scene: 'ours.tres', diff: 'theirs.tres' }
    const result = await execute('scene clips', input, f.ws.root)
    expect(result.error).toBeNull()
    expect(result.data).toMatchObject({
      diff: [
        {
          largest: [
            { track: expect.stringContaining('Half') as unknown, max: expect.closeTo(180, 2) },
            { track: expect.stringContaining('Small') as unknown, max: expect.closeTo(0.01, 3) },
            { max: 0 },
            { max: 0 },
          ],
        },
      ],
    })
  },
  testLimitMs,
)

// LeftFoot rises by 2 units. Its two vertices at Y=-1 follow 75% of that motion,
// and the scene root adds 3. The lower, Hips-weighted vertex must be excluded.
const lift = `[gd_resource type="Animation" format=3]

[resource]
length = 1.0
tracks/0/type = "position_3d"
tracks/0/path = NodePath("SourceSkeleton:LeftFoot")
tracks/0/keys = PackedFloat32Array(0, 1, 0, 1, 0, 1, 1, 0, 3, 0)
`

withGodot(
  'samples weighted foot mesh height',
  async () => {
    const body = await Bun.file(new URL('./fixtures/foot-body.tscn', import.meta.url)).text()
    const f = fixtures({
      'project.godot': 'config_version=5\n',
      'lift.tres': lift,
      'body.tscn': body,
    })
    const input = { scene: 'lift.tres', body: 'body.tscn' }
    const result = await execute('scene clips', input, f.ws.root)
    expect(result.error).toBeNull()
    expect(result.data).toMatchObject({
      clips: [
        {
          footHeight: {
            feet: [
              { bone: 'LeftFoot', minY: 2, maxY: 3.5, minAt: 0 },
              { bone: 'RightFoot', minY: 2.5, maxY: 2.5, minAt: 0 },
            ],
            samples: 31,
          },
        },
      ],
    })
  },
  testLimitMs,
)
