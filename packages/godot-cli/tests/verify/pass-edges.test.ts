// A pass key and record at their edges: no git, git failing, a pinned run, and the cap on passes.
import { chmodSync, existsSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { git } from '@agent-tools/engine-runtime'
import { expect, it } from 'vitest'

import { workspace } from '../../src/core/context.ts'
import { checkoutTree, gitTree, keepPass, passKey } from '../../src/verify/passes.ts'
import { gateReuse } from '../../src/verify/reuse.ts'
import { defined, useFixtures } from '../support/fixtures.ts'
import { passCheckout } from '../support/pass-fixture.ts'

const fixture = useFixtures()
const gate = { files: [], changed: false, noGodot: true, staged: false, scenarios: [] }

it('a git call that fails gives no answer, and a tree git cannot add has none', () => {
  const { f } = passCheckout(fixture)
  expect(gitTree(f.ws, ['rev-parse', '--verify', '--quiet', 'no-such-ref'])).toBeUndefined()
  f.write('locked.md', '# Locked\n')
  chmodSync(join(f.ws.root, 'locked.md'), 0o000)
  try {
    expect(checkoutTree(f.ws)).toBeUndefined()
  } finally {
    chmodSync(join(f.ws.root, 'locked.md'), 0o644)
  }
})

it("a pinned run's pass is kept only while the run still judges its pinned tree", () => {
  const { f, ctx } = passCheckout(fixture)
  const tree = git(f.ws.root, ['rev-parse', 'HEAD^{tree}'])
  const pinned = { ...ctx, env: { ...ctx.env, GODOT_CLI_PINNED_TREE: tree } }
  const key = defined(passKey(pinned, 'verify', {}))
  expect(key.pinned).toBe(true)
  expect(keepPass({ ...ctx, env: { ...ctx.env, GODOT_CLI_PINNED_TREE: '' } }, key)).toBe(false)
  expect(keepPass(pinned, key)).toBe(true)
})

it('a gate outside git neither finds nor keeps a pass', () => {
  const root = mkdtempSync(join(tmpdir(), 'reuse-no-git-'))
  writeFileSync(join(root, 'project.godot'), 'config_version=5\n')
  const ctx = { ws: workspace(root), env: {}, signal: new AbortController().signal }
  const reuse = gateReuse(ctx, { ...gate, changed: true })
  reuse.keep()
  expect(reuse.earlier).toBeUndefined()
  expect(existsSync(join(ctx.ws.state, 'passes'))).toBe(false)
})

it('a changed-files gate before the first commit keys on no HEAD', () => {
  const root = mkdtempSync(join(tmpdir(), 'reuse-unborn-'))
  writeFileSync(join(root, 'project.godot'), 'config_version=5\n')
  git(root, ['init', '-q'])
  const ctx = { ws: workspace(root), env: {}, signal: new AbortController().signal }
  expect(passKey(ctx, 'verify', {})).toBeDefined()
  expect(gateReuse(ctx, { ...gate, changed: true }).earlier).toBeUndefined()
})
