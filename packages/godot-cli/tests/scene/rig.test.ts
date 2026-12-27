import { describe, expect, it } from 'vitest'

import { clipsText, globMatches, rigText, type Bone } from '../../src/scene/rig-text.ts'

const bone = (index: number, name: string, parent: string, depth: number): Bone => ({
  index,
  name,
  parent,
  depth,
  origin: [0, 1, 0],
  rotation: [0, 0, 0],
  scale: [1, 1, 1],
  global: [0, 1, 0],
})

const skeleton = {
  path: 'Armature/Skeleton3D',
  motionScale: 1,
  bones: [bone(0, 'Hips', '', 0), bone(1, 'LeftHand', 'Hips', 1), bone(2, 'RightHand', 'Hips', 1)],
}

describe('globs', () => {
  it('matches * and ? without case, and treats other characters literally', () => {
    expect(globMatches('LeftHand', '*hand')).toBe(true)
    expect(globMatches('Bone.001', 'Bone.00?')).toBe(true)
    expect(globMatches('Bone_001', 'Bone.001')).toBe(false)
  })
})

describe('scene rig text', () => {
  it('indents each bone under its parent, and keeps only the bones the filter matches', () => {
    const all = rigText({ scene: 'res://a.glb', bone: '', skeletons: [skeleton] })
    expect(all).toMatch(/\n {2}\[0\] Hips.*\n {4}\[1\] LeftHand/u)
    const hands = rigText({ scene: 'res://a.glb', bone: '*Left*', skeletons: [skeleton] })
    expect(hands).toContain('LeftHand')
    expect(hands).not.toContain('RightHand')
    expect(hands).toContain('3 bones, 1 matching')
    const selected = rigText({
      scene: 'res://a.glb',
      bone: '{Hips,*Right*}',
      skeletons: [skeleton],
    })
    expect(selected).toContain('Hips')
    expect(selected).toContain('RightHand')
    expect(selected).not.toContain('LeftHand')
  })

  it('cuts a long rig, saying how to narrow it', () => {
    const bones = Array.from({ length: 1000 }, (_, at) => bone(at, `Bone${at}`, '', 0))
    const text = rigText({ scene: 'res://a.glb', bone: '', skeletons: [{ ...skeleton, bones }] })
    expect(text).not.toContain('Bone999')
    expect(text).toContain('--bone')
  })
})

describe('scene clips text', () => {
  it('lists for a compared pair the tracks one side lacks and the largest differences', () => {
    const text = clipsText({
      scene: 'res://a.glb',
      other: 'res://b.tres',
      clips: [],
      names: [],
      diff: [
        {
          clip: 'walk',
          other: 'walk',
          missing: false,
          lengths: [1, 1.2],
          tracks: [2, 1],
          onlyOurs: ['Skeleton3D:Hips (rotation)'],
          onlyTheirs: ['Skeleton3D:Spine (scale)'],
          largest: [{ track: 'Skeleton3D:Hips (position)', max: 1, at: 1, keys: [2, 2] }],
        },
        { clip: '', other: 'run', missing: true },
      ],
    })
    expect(text).toContain('only here: Skeleton3D:Hips (rotation)')
    expect(text).toContain('Skeleton3D:Hips (position): up to 1 at 1 s')
    expect(text).toContain('only in the other: run')
    expect(text).toContain('only in the other: Skeleton3D:Spine (scale)')
  })
})

describe('scene clips sampled poses text', () => {
  const clip = {
    name: 'idle',
    length: 1,
    loop: 'linear',
    step: 0.03,
    tracks: 0,
    types: {},
    root: null,
  }

  it("names a sampled bone's frame and its mean, or why it couldn't be sampled", () => {
    const pose = {
      rotation: [0, 0, 0, 1] as const,
      degrees: [0, 0, 0] as const,
      yAxis: [0, 1, 0] as const,
      origin: [0, 0, 0] as const,
    }
    const bones = [{ bone: 'Hand', samples: [pose], mean: { ...pose, spreadDegrees: 4 } }]
    const sampled = { ...clip, bonePoses: { frame: 'Arm', times: [0], bones } }
    const missing = { ...clip, name: 'run', bonePoses: { unavailable: 'no skeleton' } }
    const text = clipsText({ scene: 'res://a.glb', other: '', clips: [sampled, missing] })
    expect(text).toMatch(/Arm.*\n {4}Hand: .*spread 4 deg/u)
    expect(text).toContain('no skeleton')
  })
})
