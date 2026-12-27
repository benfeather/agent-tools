// scene views and scene walk on the real engine, drawn: a floor with a hole in it, shot
// from two views through a setup hook, and walked past the hole. The dev shell, where CI's
// engine-tests job runs, gives the engine, Xvfb, ImageMagick and ffmpeg.
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { expect } from 'vitest'
import { z } from 'zod'

import { execute } from '../../src/core/operations.ts'
import { loadOperations } from '../../src/registry.ts'
import { drawnRender, useFixtures, withDrawing, testLimitMs } from '../support/fixtures.ts'

await loadOperations()

const fixtures = useFixtures()

// A 20 m floor in two halves with a 4 m gap between them at z = -6, under a sky.
const world = `extends Node3D
func _ready() -> void:
\tvar env := WorldEnvironment.new()
\tenv.environment = Environment.new()
\tenv.environment.background_mode = Environment.BG_SKY
\tenv.environment.sky = Sky.new()
\tenv.environment.sky.sky_material = ProceduralSkyMaterial.new()
\tadd_child(env)
\tadd_child(DirectionalLight3D.new())
\t_box(Vector3(0, -0.5, 0), Vector3(20, 1, 8))
\t_box(Vector3(0, -0.5, -14), Vector3(20, 1, 12))
func _box(at: Vector3, size: Vector3) -> void:
\tvar mesh := MeshInstance3D.new()
\tvar box := BoxMesh.new()
\tbox.size = size
\tmesh.mesh = box
\tmesh.position = at
\tadd_child(mesh)
`
// Seen from a hold: a lamp lit one frame in three, which flags the same frames every time, and a
// panel whose grey no seed fixes, so the runs differ. The panel keeps each grey for ten frames:
// changing with every one, it hid a random share of the lamp's flags.
const flicker = `extends Node3D
var lamp := StandardMaterial3D.new()
var panel := StandardMaterial3D.new()
func _ready() -> void:
\t_face(Vector3(-1, 0, -3), lamp)
\t_face(Vector3(1, 0, -3), panel)
func _process(_delta: float) -> void:
\tlamp.albedo_color = Color.WHITE if Engine.get_process_frames() % 3 == 0 else Color.DIM_GRAY
\tif Engine.get_process_frames() % 10 == 0:
\t\tvar grey := randf()
\t\tpanel.albedo_color = Color(grey, grey, grey)
func _face(at: Vector3, material: StandardMaterial3D) -> void:
\tvar mesh := MeshInstance3D.new()
\tmesh.mesh = QuadMesh.new()
\tmaterial.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
\tmesh.material_override = material
\tmesh.position = at
\tadd_child(mesh)
`
// Leaves word of each view it applies, with a key of the view's own that only the hook reads.
const hook = `extends RefCounted
func apply_view(view: Dictionary, _camera: Camera3D) -> void:
\tvar word := FileAccess.open("res://hooked/%s" % view.name, FileAccess.WRITE)
\tword.store_string(str(view.get("light", "no light")))
\tword.close()
`

const manifestFrame = z.looseObject({
  image: z.string().nullable(),
  sampled: z.boolean(),
  at: z.array(z.number()),
  segment: z.string(),
})

// A PNG of one pixel.
const pixel =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='

const project = () =>
  fixtures({
    'project.godot': 'config_version=5\n',
    'world.gd': world,
    'hook.gd': hook,
    'hooked/.gdignore': '',
    'flicker.gd': flicker,
    'flicker.tscn':
      '[gd_scene load_steps=2 format=3]\n\n[ext_resource type="Script" path="res://flicker.gd" id="1"]\n\n[node name="World" type="Node3D"]\nscript = ExtResource("1")\n',
    'flicker.json': JSON.stringify({
      scene: 'res://flicker.tscn',
      settle: { cap: 0 },
      segments: [{ name: 'watch', keys: [{ at: [0, 0, 0], yaw: 0, pitch: 0, hold: 6 }] }],
    }),
    'main.tscn':
      '[gd_scene load_steps=2 format=3]\n\n[ext_resource type="Script" path="res://world.gd" id="1"]\n\n[node name="World" type="Node3D"]\nscript = ExtResource("1")\n',
    'views.json': JSON.stringify({
      scene: 'res://main.tscn',
      setup: 'res://hook.gd',
      views: [
        { name: 'gap', at: [0, 3, 0], look: [0, 0, -6], concept: 'concept.png' },
        { name: 'far', at: [0, 2, 3], yaw: 0, pitch: 0, light: 'dusk' },
      ],
    }),
    'walk.json': JSON.stringify({
      scene: 'res://main.tscn',
      segments: [
        {
          name: 'over',
          seconds: 1,
          keys: [
            { at: [0, 2, 3], pitch: -30 },
            { at: [0, 2, -3], pitch: -30 },
          ],
        },
        // Straight down over the near floor, clear of its edges: nothing for a detector to flag.
        {
          name: 'down',
          seconds: 1,
          keys: [
            { at: [0, 2, 2], pitch: -89 },
            { at: [0, 2, -1], pitch: -89 },
          ],
        },
      ],
    }),
  })

withDrawing(
  'scene views shoots each view through the hook, and pairs it with a before shot',
  async () => {
    const f = project()
    // What an earlier run shot: one of the two views, so the other's column has a gap.
    mkdirSync(join(f.ws.root, '.tmp/a'), { recursive: true })
    writeFileSync(join(f.ws.root, '.tmp/a/gap.png'), Buffer.from(pixel, 'base64'))
    const result = await execute(
      'scene views',
      {
        views: 'views.json',
        resolution: '320x180',
        render: drawnRender,
        out: '.tmp/b',
        before: '.tmp/a',
      },
      f.ws.root,
    )
    expect(result.error).toBeNull()
    const data = z.looseObject({ sheet: z.string(), manifest: z.string() }).parse(result.data)
    expect(existsSync(data.sheet)).toBe(true)
    const shots = z
      .looseObject({
        shots: z.array(
          z.looseObject({ name: z.string(), path: z.string(), size: z.array(z.number()) }),
        ),
      })
      .parse(JSON.parse(readFileSync(data.manifest, 'utf8'))).shots
    expect(shots.map((shot) => shot.name)).toEqual(['gap', 'far'])
    for (const shot of shots) {
      expect(existsSync(shot.path)).toBe(true)
      expect(shot.size).toEqual([320, 180])
    }
    const hooked = (view: string) => readFileSync(join(f.ws.root, 'hooked', view), 'utf8')
    expect([hooked('gap'), hooked('far')]).toEqual(['no light', 'dusk'])
  },
  testLimitMs,
)

withDrawing(
  'scene walk maps every frame to its pose, keeps the ones it names, and flags the hole it passes and nothing over sound floor',
  async () => {
    const f = project()
    const result = await execute(
      'scene walk',
      { path: 'walk.json', resolution: '320x180', render: drawnRender, fps: 10, out: '.tmp/walk' },
      f.ws.root,
    )
    expect(result.error).toBeNull()
    const data = z
      .looseObject({
        manifest: z.string(),
        report: z.string(),
        sheets: z.array(z.string()),
        runs: z.string(),
      })
      .parse(result.data)
    expect(data.runs).toBe('two runs, aligned')
    const frames = z
      .looseObject({ frames: z.array(manifestFrame) })
      .parse(JSON.parse(readFileSync(data.manifest, 'utf8'))).frames
    const kept = frames.flatMap((frame) => frame.image ?? [])
    expect(kept.length).toBeLessThan(frames.length)
    expect(kept.every((image) => existsSync(image))).toBe(true)
    expect(frames.filter((frame) => frame.sampled && frame.image === null)).toEqual([])
    for (const sheet of data.sheets) expect(existsSync(sheet)).toBe(true)
    const report = z
      .looseObject({
        flags: z.array(z.looseObject({ kind: z.string(), first: z.number(), last: z.number() })),
      })
      .parse(JSON.parse(readFileSync(data.report, 'utf8')))
    expect(report.flags.map((flag) => flag.kind)).toContain('hole')
    expect(report.flags.map((flag) => flag.kind)).not.toContain('run-flicker')
    const flagged = report.flags.flatMap(({ first, last }) => frames.slice(first, last + 1))
    expect(frames.some((frame) => frame.segment === 'down')).toBe(true)
    expect(flagged.filter((frame) => frame.segment === 'down')).toEqual([])
  },
  240_000,
)

withDrawing(
  'scene walk tiles every flag, pairs a run-flicker with its repeat, and leaves only what it names',
  async () => {
    const f = project()
    const out = join(f.ws.root, '.tmp/flicker')
    // What an earlier walk left there, and a file of the caller's own.
    mkdirSync(join(out, 'frames'), { recursive: true })
    for (const name of ['frames/09999.png', 'flagged-99.png', 'notes.md'])
      writeFileSync(join(out, name), '')
    const result = await execute(
      'scene walk',
      { path: 'flicker.json', resolution: '320x180', render: drawnRender, fps: 10, out },
      f.ws.root,
    )
    expect(result.error).toBeNull()
    const data = z
      .looseObject({
        manifest: z.string(),
        report: z.string(),
        flagged: z.array(z.string()),
        counts: z.record(z.string(), z.number()),
      })
      .parse(result.data)
    const { flags } = z
      .looseObject({
        flags: z.array(
          z.looseObject({ kind: z.string(), sheet: z.string(), images: z.array(z.string()) }),
        ),
      })
      .parse(JSON.parse(readFileSync(data.report, 'utf8')))
    expect(flags.length).toBeGreaterThan(16)
    expect(Object.values(data.counts).reduce((sum, count) => sum + count, 0)).toBe(flags.length)
    expect(new Set(flags.map((flag) => flag.sheet))).toEqual(new Set(data.flagged))
    expect(data.flagged.length).toBeGreaterThan(1)
    expect(data.flagged.every((sheet) => existsSync(sheet))).toBe(true)

    const pair = flags.find((flag) => flag.kind === 'run-flicker')?.images ?? []
    expect(pair).toHaveLength(3)
    const [first, repeat, difference] = pair.map((image) => readFileSync(image))
    expect(first?.equals(repeat ?? first)).toBe(false)
    expect(difference?.subarray(1, 4).toString()).toBe('PNG')

    const { frames } = z
      .looseObject({ frames: z.array(manifestFrame) })
      .parse(JSON.parse(readFileSync(data.manifest, 'utf8')))
    const named = new Set([
      ...frames.flatMap((frame) => frame.image ?? []),
      ...flags.flatMap((flag) => flag.images),
    ])
    const left = readdirSync(join(out, 'frames')).map((name) => join(out, 'frames', name))
    expect(new Set(left)).toEqual(named)
    expect(existsSync(join(out, 'flagged-99.png'))).toBe(false)
    expect(existsSync(join(out, 'notes.md'))).toBe(true)
    expect(existsSync(join(f.ws.root, '.tmp/godot-cli/jobs', result.jobId ?? '', 'drawing'))).toBe(
      false,
    )
  },
  testLimitMs,
)
