// The sheets and the video a walk makes of its frames, without the engine.
import { ownEnv } from '@agent-tools/engine-runtime'
import { describe, expect, it } from 'vitest'

import { Job } from '../../src/core/jobs.ts'
import { walkPictures } from '../../src/scene/walk-outputs.ts'
import { useFixtures } from '../support/fixtures.ts'

const fixtures = useFixtures()

describe('scene walk pictures', () => {
  const nothing = { frames: [], sampled: [], states: [], flags: [], kept: '' }

  it('says why there is no video when ffmpeg is missing or fails', async () => {
    const f = fixtures({ 'project.godot': 'config_version=5\n' })
    const job = new Job(f.ws, 'fixture', {})
    try {
      const ctx = (env: Record<string, string | undefined>) => ({
        ws: f.ws,
        env,
        signal: new AbortController().signal,
        job,
      })
      const video = { dir: f.ws.root, fps: 10, output: `${f.ws.root}/walk.mp4` }
      const videoOf = async (env: Record<string, string | undefined>) =>
        (await walkPictures(ctx(env), { ...nothing, out: f.ws.root }, video)).video
      expect(await videoOf({ PATH: '' })).toContain('not on the PATH')
      expect(await videoOf(ownEnv())).toContain('ffmpeg failed')
      expect(job.record.artifacts).toEqual([])
    } finally {
      job.finish('passed', null)
    }
  })
})
