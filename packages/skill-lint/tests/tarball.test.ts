import { chmod, cp, mkdir, mkdtemp, readFile, realpath, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { FIXTURES } from './fixtures.ts'

/** This package's folder, which `bun pm pack` packs unless PACKED_TARBALL names a tarball packed already. */
const PACKAGE = join(import.meta.dirname, '..')

const NAME = '@benfeather/skill-lint'

let scratch = ''
let project = ''

/** What a finished command left behind. */
type Result = { readonly exitCode: number; readonly stdout: string; readonly stderr: string }

/**
 * Runs a command in a folder.
 *
 * @param command - The program and its arguments.
 * @param cwd - Where it runs.
 * @param path - Its PATH.
 * @returns Its exit code and output.
 */
async function run(command: string[], cwd: string, path = Bun.env['PATH']): Promise<Result> {
  const env = { ...Bun.env, PATH: path }
  const child = Bun.spawn(command, { cwd, env, stdout: 'pipe', stderr: 'pipe' })
  const [stdout, stderr, exitCode] = await Promise.all([
    new Response(child.stdout).text(),
    new Response(child.stderr).text(),
    child.exited,
  ])
  return { exitCode, stdout, stderr }
}

/**
 * Runs a setup command and fails the test when it fails.
 *
 * @param command - The program and its arguments.
 * @param cwd - Where it runs.
 * @returns Its stdout, trimmed.
 */
async function mustRun(command: string[], cwd: string): Promise<string> {
  const { exitCode, stdout, stderr } = await run(command, cwd)
  if (exitCode !== 0) throw new Error(`${command.join(' ')} exited ${exitCode}: ${stderr}`)
  return stdout.trim()
}

/**
 * Runs the installed `skill-lint` from the project, with a stand-in `uvx` that finds every skill
 * valid, so the test needs no network.
 *
 * @param args - Its arguments.
 * @returns What it left behind.
 */
function skillLint(...args: string[]): Promise<Result> {
  const path = `${join(scratch, 'bin')}:${Bun.env['PATH'] ?? ''}`
  return run([join(project, 'node_modules', '.bin', 'skill-lint'), ...args], project, path)
}

beforeAll(async () => {
  scratch = await mkdtemp(join(tmpdir(), 'skill-lint-tarball-'))
  project = join(scratch, 'project')
  await mkdir(project)
  await mkdir(join(scratch, 'bin'))
  await writeFile(join(scratch, 'bin', 'uvx'), '#!/bin/sh\nexit 0\n')
  await chmod(join(scratch, 'bin', 'uvx'), 0o755)
  const tarball =
    Bun.env['PACKED_TARBALL'] ??
    (await mustRun(['bun', 'pm', 'pack', '--quiet', '--destination', scratch], PACKAGE))
      .split('\n')
      .at(-1) ??
    ''
  const manifest = { name: 'scratch', private: true, dependencies: { [NAME]: `file:${tarball}` } }
  await writeFile(join(project, 'package.json'), JSON.stringify(manifest))
  await mustRun(['bun', 'install', '--silent'], project)
})

afterAll(async () => {
  await rm(scratch, { recursive: true, force: true })
})

describe('the packed tarball, installed in a project outside this repo', () => {
  it('installs skill-lint as the bundled entry point in dist/', async () => {
    const installed = join(project, 'node_modules', NAME)
    expect(await realpath(join(project, 'node_modules', '.bin', 'skill-lint'))).toBe(
      await realpath(join(installed, 'dist', 'cli.js')),
    )
    const { exitCode, stdout } = await skillLint('--help')
    expect(exitCode).toBe(0)
    expect(stdout).toContain('--skills')
  })

  it('says how to run it when the project has no skills folder or the flag is unknown', async () => {
    const missing = await skillLint()
    expect(missing).toMatchObject({ exitCode: 2, stderr: expect.stringContaining('--skills') })
    const misused = await skillLint('--skils', 'x')
    expect(misused).toMatchObject({ exitCode: 2, stderr: expect.stringContaining('bad-usage') })
  })

  it("lints the project's skills folder, and passes once its ratchet records the findings", async () => {
    await cp(join(FIXTURES, 'model-names'), join(project, 'skills'), { recursive: true })
    const found = await skillLint()
    expect(found).toMatchObject({ exitCode: 1, stdout: expect.stringContaining('model-names') })
    expect(await skillLint('--spec-only')).toMatchObject({ exitCode: 0 })

    expect(await skillLint('--write-ratchet')).toMatchObject({ exitCode: 0 })
    const ratchet = await readFile(join(project, 'skill-lint-ratchet.json'), 'utf8')
    expect(ratchet).toContain('model-names')
    expect(await skillLint()).toMatchObject({ exitCode: 0 })
  })
})
