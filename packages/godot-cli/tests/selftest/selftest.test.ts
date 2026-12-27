import { appendFileSync, existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { describe, expect, it, vi } from 'vitest'

import { workspace } from '../../src/core/context.ts'
import { godotPool } from '../../src/core/engine-limits.ts'
import { selftest, type SelftestMachine } from '../../src/selftest/selftest.ts'
import { setUp, tearDown } from '../../src/selftest/setup.ts'
import type { Run } from '../../src/selftest/tally.ts'
import { fakeEngine } from '../support/fake-engine.ts'
import { useFolders } from '../support/temp-folders.ts'

const folder = useFolders('selftest-')
/**
 * An addons/gut folder, as far as the selftest looks into one.
 * @returns An addons/gut folder, as far as the selftest looks into one.
 */
function gutFolder(): string {
  const gut = folder()
  writeFileSync(join(gut, 'gut_cmdln.gd'), 'extends SceneTree\n')
  return gut
}

/**
 * A godot-cli that fails every command it is given, as one whose engine is missing would.
 * @returns A godot-cli that fails every command it is given, as one whose engine is missing would.
 */
const failing: Run = async () => ({
  stdout: `${JSON.stringify({
    version: 1,
    ok: false,
    operation: null,
    jobId: null,
    data: null,
    error: { code: 'STAND_IN', message: 'not run', details: null, retryable: false },
  })}\n`,
  stderr: '',
})

/**
 * The machine the selftest runs on: a stand-in Godot, the given godot-cli, and a GPU as on macOS or
 * software drawing as on Linux.
 * @param run - The run.
 * @param gpu - Whether it uses the GPU.
 * @returns The machine the selftest runs on.
 */
function machine(run: Run, gpu: boolean): SelftestMachine {
  return { env: { GODOT: fakeEngine(folder()) }, run, software: !gpu, gpu }
}

/**
 * The selftest's printed report, as it ran with `args` on `on`, and its exit status.
 * @param args - The arguments.
 * @param json - Whether json.
 * @param on - The machine it runs on.
 * @returns The selftest's printed report, as it ran with `args` on `on`, and its exit status.
 */
async function report(args: readonly string[], json: boolean, on: SelftestMachine) {
  const log = vi.spyOn(console, 'log').mockImplementation(() => {})
  const status = await selftest(args, json, on)
  const printed = log.mock.calls.join('\n')
  log.mockRestore()
  return { status, printed }
}

it("runs each check through godot-cli in the fixture or a worktree of it, failing each command's failure", async () => {
  const roots = new Set<string>()
  const run: Run = (root, args) => {
    roots.add(root)
    return failing(root, args)
  }
  const kept = join(folder(), 'kept')
  const { status, printed } = await report(
    ['--keep', kept, '--gut', gutFolder()],
    true,
    machine(run, true),
  )
  expect(status).toBe(1)
  expect(roots.has(kept)).toBe(true)
  for (const root of roots) {
    expect(root.startsWith(kept)).toBe(true)
    expect(existsSync(join(root, 'project.godot'))).toBe(true)
  }
  expect(JSON.parse(printed)).toMatchObject({
    ok: false,
    skipped: 0,
    checks: expect.arrayContaining([
      expect.stringMatching(/^FAIL test fails a failing GUT test: /u),
      expect.stringMatching(/^FAIL scene shot draws on the GPU: /u),
      'PASS no command leaves files outside .godot/ and .tmp/',
    ]),
  })
})

it('gives the checks that run side by side the import cache the first one built', async () => {
  const uncached: string[] = []
  const run: Run = (root, args) => {
    const cache = join(root, '.godot')
    if (args.includes('import')) mkdirSync(cache)
    else if (!existsSync(cache)) uncached.push(root)
    return failing(root, args)
  }
  await report([], false, machine(run, false))
  expect(uncached).toEqual([])
})

it('skips the GUT and GPU checks without them, and reports the files a command left', async () => {
  const run: Run = (root, args) => {
    appendFileSync(join(root, 'stray.txt'), 'left behind\n')
    return failing(root, args)
  }
  const { status, printed } = await report([], false, machine(run, false))
  expect(status).toBe(1)
  expect(printed).toMatch(/^FAIL selftest: /u)
  expect(printed).toContain('SKIP test (GUT)')
  expect(printed).toContain('SKIP scene shot on the GPU')
  expect(printed).toMatch(/^FAIL no command leaves files outside .*stray\.txt/mu)
})

describe('setUp', () => {
  it('builds in a new temporary folder, removed afterwards, without GUT by default', () => {
    const setup = setUp([], {})
    expect(readdirSync(setup.root)).toEqual([])
    expect(setup).toMatchObject({ kept: false, gut: null })
    tearDown(setup)
    expect(existsSync(setup.root)).toBe(false)
  })

  it('builds in the --keep folder, made when missing, and keeps it', () => {
    const root = join(folder(), 'kept')
    const setup = setUp(['--keep', root], {})
    expect(setup).toMatchObject({ root, kept: true })
    tearDown(setup)
    expect(existsSync(root)).toBe(true)
  })

  it('refuses a --keep folder holding anything', () => {
    const root = folder()
    writeFileSync(join(root, 'notes.md'), '# Mine\n')
    expect(() => setUp(['--keep', root], {})).toThrow(/not empty/u)
  })
})

describe('tearDown', () => {
  /**
   * The pool folder godot-cli's own runs in `root`, a git checkout, take slots of, made.
   * @param root - The root folder.
   * @returns The pool folder godot-cli's own runs in `root`, a git checkout, take slots of, made.
   */
  function poolOf(root: string): string {
    Bun.spawnSync(['git', 'init', '--quiet', root])
    const { directory } = godotPool(workspace(root))
    mkdirSync(join(directory, 'holders'), { recursive: true })
    return directory
  }

  it.each<[string, () => string[]]>([
    ['a temporary fixture', () => []],
    ['a --keep fixture', () => ['--keep', join(folder(), 'kept')]],
  ])("removes %s's pool folder, once its runs have ended, and no other", (_, args) => {
    const setup = setUp(args(), {})
    const fixture = poolOf(setup.root)
    const other = poolOf(folder())
    tearDown(setup)
    expect(existsSync(fixture)).toBe(false)
    expect(existsSync(other)).toBe(true)
  })
})
