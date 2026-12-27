// From a worker's worktree, the image commands read anywhere in this checkout, the main checkout or
// a checkout holding this one (where they write is an output's rule: tests/output). A refusal names
// the roots it allows.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'

import { git } from '@agent-tools/engine-runtime'
import { afterEach, expect, it } from 'vitest'

import { workspace } from '../../src/core/context.ts'
import { imageArgument } from '../../src/image/paths.ts'
import { fixture, scratch } from '../support/fixtures.ts'

const cleanup: (() => void)[] = []
afterEach(() => {
  for (const close of cleanup.splice(0).toReversed()) close()
})

function touch(path: string): string {
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(path, '')
  return path
}

/**
 * A worktree of `root`'s repository at `path`, removed after the test.
 * @param root - The root folder.
 * @param path - The path.
 * @returns A worktree of `root`'s repository at `path`, removed after the test.
 */
function worktree(root: string, path: string): string {
  git(root, ['worktree', 'add', '-q', '--detach', path])
  cleanup.push(() => {
    git(root, ['worktree', 'remove', '--force', path])
  })
  return path
}

/**
 * A folder outside every checkout, removed after the test.
 * @returns A folder outside every checkout, removed after the test.
 */
function outside(): string {
  mkdirSync(scratch, { recursive: true })
  const folder = mkdtempSync(join(scratch, 'outside-'))
  cleanup.push(() => {
    rmSync(folder, { recursive: true, force: true })
  })
  return folder
}

/**
 * A main checkout, and a worker's worktree under its .agents/worktrees, as the orchestrator makes.
 * @returns A main checkout, and a worker's worktree under its .agents/worktrees, as the
 *   orchestrator makes.
 */
function workerCheckout() {
  const repo = fixture({ 'project.godot': 'config_version=5\n', 'assets/concept.png': '' })
  cleanup.push(repo.close)
  const main = repo.ws.root
  const wt = worktree(main, join(main, '.agents/worktrees/task'))
  const ctx = { ws: workspace(wt), env: {}, signal: new AbortController().signal }
  return { main, wt, ctx }
}

it("a worktree reads its own .tmp and the main checkout's assets, and is told so outside both", () => {
  const { main, wt, ctx } = workerCheckout()
  const concept = join(main, 'assets/concept.png')
  expect(imageArgument(ctx, `${concept}=Concept`)).toEqual({ source: concept, label: 'Concept' })
  const own = touch(join(wt, '.tmp/own.png'))
  expect(imageArgument(ctx, '.tmp/own.png').source).toBe(own)
  expect(imageArgument(ctx, own).source).toBe(own)
  const refuse = () => imageArgument(ctx, touch(join(outside(), 'stray.png')))
  expect(refuse).toThrow(wt)
  expect(refuse).toThrow(main)
})

it("a worker reads a coordinator's assets, when the coordinator is a worktree", () => {
  const repo = fixture({ 'project.godot': 'config_version=5\n', 'assets/concept.png': '' })
  cleanup.push(repo.close)
  const coordinator = worktree(repo.ws.root, join(outside(), 'coordinator'))
  const wt = worktree(repo.ws.root, join(coordinator, '.agents/worktrees/task'))
  const ctx = { ws: workspace(wt), env: {}, signal: new AbortController().signal }
  const concept = join(coordinator, 'assets/concept.png')
  expect(imageArgument(ctx, concept).source).toBe(concept)
})
