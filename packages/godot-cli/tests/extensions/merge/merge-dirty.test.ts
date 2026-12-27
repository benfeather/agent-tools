// Uncommitted work in the branch's worktree stops merge check before its gate, as its checks would
// judge what a landing doesn't push.
import { chmodSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { git } from '@agent-tools/engine-runtime'
import { afterEach, expect, it } from 'vitest'

import { cleanup, commit, gateRuns, land, merge, repos } from '../../support/merge-repos.ts'

afterEach(() => {
  for (const close of cleanup.splice(0).toReversed()) close()
})

it('an edit, an untracked file or a staged edit whose file is restored stops the merge before its gate, named', async () => {
  const r = repos()
  commit(r.wt, 'game/b.gd', 'extends Node\n')
  const script = join(r.wt, 'game/b.gd')
  const stopped = async (file: string) => {
    const result = await merge(r)
    expect(result.error?.code).toBe('UNCOMMITTED_CHANGES')
    expect(result.error?.details).toMatchObject({ files: [file] })
    expect(gateRuns(r)).toEqual([])
  }
  writeFileSync(script, 'extends Node2D\n')
  await stopped('game/b.gd')
  git(r.wt, ['add', 'game/b.gd'])
  writeFileSync(script, 'extends Node\n')
  await stopped('game/b.gd')
  git(r.wt, ['reset', '-q', '--hard'])
  writeFileSync(join(r.wt, 'notes.txt'), 'never added')
  await stopped('notes.txt')
})

/**
 * A check of branch agent whose gate runs `does` in the worktree.
 * @param does - The does.
 * @returns A check of branch agent whose gate runs `does` in the worktree.
 */
async function gateDoes(does: string) {
  const r = repos()
  commit(r.wt, 'game/b.gd', 'extends Node\n')
  const result = await merge(r, {}, { FAKE_GATE_DOES: does })
  return result
}

it('a file the gate edits or leaves untracked stops the merge before its verdict, named', async () => {
  const result = await gateDoes('echo edited > game/b.gd && echo stray > notes.txt')
  expect(result.error?.code).toBe('UNCOMMITTED_CHANGES')
  expect(result.error?.message).toContain('The gate left')
  expect(result.error?.details).toMatchObject({
    files: expect.arrayContaining(['game/b.gd', 'notes.txt']) as unknown,
  })
})

it('a commit the gate makes stops the merge before its verdict', async () => {
  const result = await gateDoes('git commit -q --allow-empty -m hook')
  expect(result.error?.code).toBe('HEAD_MOVED')
})

it('a commit hook that amends the merge into a commit the gate fails stops it', async () => {
  const r = repos()
  commit(r.wt, 'game/b.gd', 'extends Node\n')
  land(r, 'game/c.gd', 'extends Node\n')
  // The staged merge passed its hooks; then one amends a file into the commit, and leaves it clean.
  const hook = join(r.root, '.git/hooks/post-commit')
  const amend =
    'echo broken > game/broken.gd && git add game/broken.gd && git commit -q --amend --no-edit'
  writeFileSync(hook, `#!/bin/sh\n[ -e game/broken.gd ] || { ${amend}; }\n`)
  chmodSync(hook, 0o755)
  // The stand-in gate fails the tree it is started on when that holds the file.
  const fails = '! git cat-file -e "$GODOT_CLI_PINNED_TREE:game/broken.gd" 2>/dev/null'
  const result = await merge(r, {}, { FAKE_GATE_DOES: fails })
  expect(git(r.wt, ['status', '--porcelain'])).toBe('')
  expect(git(r.wt, ['show', 'HEAD:game/broken.gd'])).toBe('broken')
  expect(result.error?.code).toBe('GATE_FAILED')
})
