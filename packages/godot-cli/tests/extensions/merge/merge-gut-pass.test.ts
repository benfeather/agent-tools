// merge check keeps the pass a merged tree's GUT tests gave, and returns it for a rerun on the same
// tree under the same settings.
import { renameSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { afterEach, expect } from 'vitest'

import { loggedEngine } from '../../support/fake-engine.ts'
import { inIsolation, testLimitMs } from '../../support/fixtures.ts'
import { cleanup, commit, land, merge } from '../../support/merge-repos.ts'
import { testJob, testsOf, withTests } from '../../support/merge-gut.ts'
import { textOf } from '../../support/text-of.ts'

afterEach(() => {
  for (const close of cleanup.splice(0).toReversed()) close()
})

inIsolation(
  'a rerun on the same merged tree returns the pass its tests gave, naming its job, until the target moves',
  async () => {
    const { r, env, gutRuns } = withTests()
    commit(r.wt, 'game/net.gd', 'extends Node\nvar peers := 0\n')
    const first = await merge(r, {}, env)
    expect(first.error).toBeNull()
    expect(testsOf(first.data).reused).toBeUndefined()
    // Both tests the diff reaches play in one GUT run.
    expect(gutRuns()).toHaveLength(1)
    expect(gutRuns()[0]).toMatch(/fine_test\.gd.*peer_test\.gd|peer_test\.gd.*fine_test\.gd/u)
    const job = testJob(r)
    const landed = await merge(r, {}, env)
    expect(landed.error).toBeNull()
    expect(gutRuns()).toHaveLength(1)
    expect(testsOf(landed.data).reused).toBe(job)
    expect(textOf('merge check', landed.data)).toContain(`Ran no GUT tests: job ${job} passed`)
    // The target's new commit makes another merged tree.
    land(r, 'docs/notes.md', '# Notes\n')
    const moved = await merge(r, {}, env)
    expect(moved.error).toBeNull()
    expect(testsOf(moved.data).reused).toBeUndefined()
    expect(gutRuns()).toHaveLength(2)
  },
  testLimitMs,
)

inIsolation(
  "a cap, an engine or a flag from the worktree's own .env is another verdict, so the tests run again; a session's variable isn't",
  async () => {
    const { r, env, gutRuns } = withTests()
    commit(r.wt, 'game/net.gd', 'extends Node\nvar peers := 0\n')
    const other = loggedEngine(join(r.f.dir, 'other-engine'))
    writeFileSync(join(r.root, '.git/info/exclude'), '.env\n')
    // The .env, which git ignores, is the one place that names an engine. The merge's own
    // environment sets a cap too, which must not hide the .env's from the pass's key.
    const held = async (dotenv: readonly string[], session: string) => {
      writeFileSync(join(r.wt, '.env'), `${dotenv.join('\n')}\n`)
      const inherited = {
        ...env,
        GODOT: undefined,
        CHECK_TEST_LIMIT: '999',
        AGENT_SESSION: session,
      }
      const result = await merge(r, {}, inherited)
      expect(result.error).toBeNull()
      const reused = testsOf(result.data).reused !== undefined
      return { reused, runs: [gutRuns().length, other.gutRuns().length] }
    }
    const engine = `GODOT=${env.GODOT}`
    const first = await held([engine, 'CHECK_TEST_LIMIT=500'], 'a')
    expect(first).toEqual({ reused: false, runs: [1, 0] })
    const recapped = await held([engine, 'CHECK_TEST_LIMIT=400'], 'a')
    expect(recapped).toEqual({ reused: false, runs: [2, 0] })
    const reengined = await held([`GODOT=${other.path}`, 'CHECK_TEST_LIMIT=400'], 'a')
    expect(reengined).toEqual({ reused: false, runs: [2, 1] })
    // A flag the .env sets, which a test or autoload could read.
    const flagged = [`GODOT=${other.path}`, 'CHECK_TEST_LIMIT=400', 'DEBUG_SPAWNS=1']
    expect(await held(flagged, 'a')).toEqual({ reused: false, runs: [2, 2] })
    // A session's own variable, which another agent's merge sets differently.
    expect(await held(flagged, 'b')).toEqual({ reused: true, runs: [2, 2] })
  },
  testLimitMs,
)

inIsolation(
  'files a GUT run leaves behind stop the merge, and keep no pass for a rerun to return',
  async () => {
    const { r, env, gutRuns } = withTests()
    commit(r.wt, 'game/net.gd', 'extends Node\nvar peers := 0\n')
    const stray = join(r.wt, 'stray.txt')
    const dirty = await merge(r, {}, { ...env, FAKE_ENGINE_WRITES: stray })
    expect(dirty.error?.code).toBe('UNCOMMITTED_CHANGES')
    expect(dirty.error?.message).toContain('Its GUT tests left')
    renameSync(stray, join(r.f.dir, 'stray.txt'))
    const clean = await merge(r, {}, env)
    expect(clean.error).toBeNull()
    expect(testsOf(clean.data).reused).toBeUndefined()
    expect(gutRuns()).toHaveLength(2)
  },
  testLimitMs,
)
