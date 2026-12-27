import { chmod, copyFile, mkdir, mkdtemp, realpath, rm, symlink } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { type ExecResult, spawnExec } from '../src/exec.ts'
import { writeFiles } from './git-repo.ts'

const DOCTOR = join(import.meta.dirname, '..', 'scripts', 'doctor.sh')
const SECRET = 'stand-in-secret'
const PIN = '9.9.9'
/** What doctor.sh takes from the system; every other program is a stand-in. */
const SYSTEM = ['cat', 'dirname', 'env', 'grep', 'mktemp', 'rm', 'sed', 'sh', 'tail']
const REFUSED = 'The model is not supported when using Codex with a ChatGPT account.'
const PESTS_FIXTURES = ['dev-menu-tickets', 'route-query-research', 'even-resort-clock']

const version = (text: string): string => `#!/bin/sh\necho '${text}'\n`

/** A Linux machine that has everything, as files under one folder. */
const COMPLETE: Readonly<Record<string, string>> = {
  'skills/package.json': `{\n  "packageManager": "bun@${PIN}"\n}\n`,
  'skills/packages/evals/node_modules/zod/package.json': '{}',
  'skills/packages/evals/src/harnesses/codex.ts': "models: { standard: 'paid-model' },\n",
  ...Object.fromEntries(
    PESTS_FIXTURES.flatMap((name) => [
      [`pests-included/.evals/${name}/fixture.json`, '{}'],
      [`pests-included/.evals/${name}/repo.git/HEAD`, ''],
    ]),
  ),
  // `worktree list` names the main checkout, wherever the script runs
  'bin/git': '#!/bin/sh\n[ "$1" = --version ] && echo git || echo "worktree $MAIN"\n',
  'bin/jq': version('jq'),
  'bin/python3': version('python3'),
  'bin/claude': version('claude'),
  'bin/bun': version(PIN),
  'bin/codex': version('codex'),
  'bin/uname': version('Linux'),
  'bin/nix':
    '#!/bin/sh\n[ "$1" = --version ] && echo nix && exit\nshift 3\nPATH="$SHELL_BIN:$PATH" exec "$@"\n',
  'shell/bun': version(PIN),
  'shell/godot': version('godot'),
  'shell/unshare': '#!/bin/sh\n',
}

/** How a machine differs from the complete one. */
interface Machine {
  readonly without?: readonly string[]
  readonly files?: Readonly<Record<string, string>>
  readonly env?: Readonly<Record<string, string>>
  /** The checkout doctor.sh runs in, when it is a linked worktree. */
  readonly checkout?: string
}

const isProgram = (path: string): boolean => /^(?:bin|shell)\//u.test(path)

/**
 * Writes files, the programs among them executable.
 *
 * @param root - The folder.
 * @param files - Relative path to text.
 */
async function install(root: string, files: Readonly<Record<string, string>>): Promise<void> {
  await writeFiles(root, files)
  await Promise.all(
    Object.keys(files)
      .filter((path) => isProgram(path))
      .map((path) => chmod(join(root, path), 0o755)),
  )
}

let suite = ''
// The complete machine's programs, which every machine links to: macOS scans each new one it runs.
const shared = (): string => join(suite, 'shared')

beforeAll(async () => {
  suite = await realpath(await mkdtemp(join(tmpdir(), 'evals-doctor-')))
  await install(shared(), COMPLETE)
  await Promise.all(
    SYSTEM.map((name) => symlink(Bun.which(name) ?? '', join(shared(), 'bin', name))),
  )
})
afterAll(async () => {
  await rm(suite, { recursive: true })
})

/**
 * Runs doctor.sh, under macOS's own bash 3.2 there, on a machine of stand-ins.
 *
 * @param machine - How the machine differs from the complete one.
 * @returns The doctor's exit code and output.
 */
async function doctor(machine: Machine = {}): Promise<ExecResult> {
  const { without = [], files = {}, checkout = 'skills' } = machine
  const root = await mkdtemp(join(suite, 'machine-'))
  const kept = Object.keys(COMPLETE).filter(
    (path) => !(path in files) && !without.some((gone) => `${path}/`.startsWith(`${gone}/`)),
  )
  const programs = [
    ...kept.filter((path) => isProgram(path)),
    ...SYSTEM.map((name) => `bin/${name}`),
  ]
  const plain = kept.filter((path) => !isProgram(path))
  await install(root, {
    ...Object.fromEntries(plain.map((path) => [path, COMPLETE[path] ?? ''])),
    ...files,
  })
  await Promise.all(['bin', 'shell'].map((dir) => mkdir(join(root, dir), { recursive: true })))
  await Promise.all(programs.map((path) => symlink(join(shared(), path), join(root, path))))

  const scripts = join(root, checkout, 'packages/evals/scripts')
  await mkdir(scripts, { recursive: true })
  await copyFile(DOCTOR, join(scripts, 'doctor.sh'))
  const bash = existsSync('/bin/bash') ? '/bin/bash' : (Bun.which('bash') ?? '')
  return spawnExec([bash, join(scripts, 'doctor.sh')], {
    env: {
      PATH: join(root, 'bin'),
      SHELL_BIN: join(root, 'shell'),
      MAIN: join(root, 'skills'),
      CLAUDE_CODE_OAUTH_TOKEN: SECRET,
      ...machine.env,
    },
  })
}

/**
 * Finds the doctor's line about one thing.
 *
 * @param result - The doctor's result.
 * @param name - The thing.
 * @returns The line, empty when there is none.
 */
const line = (result: ExecResult, name: string): string =>
  result.stdout.split('\n').find((row) => row.split(/\s+/u)[1] === name) ?? ''

describe.concurrent('doctor.sh', () => {
  it('passes a machine that has everything, and never prints its credential', async () => {
    const result = await doctor()
    expect(result).toMatchObject({ exitCode: 0, stderr: '' })
    expect(result.stdout).not.toMatch(/^(?:missing|cannot)/mu)
    expect(result.stdout).not.toContain(SECRET)
  })

  it('fails a machine that lacks what a run needs, naming each thing at once', async () => {
    const result = await doctor({
      without: ['bin/jq', 'skills/packages/evals/node_modules'],
      files: {
        'bin/claude': '#!/bin/sh\nexit 1\n',
        'bin/nix': '#!/bin/sh\nexit 1\n',
        'bin/bun': version('1.0.0'),
      },
    })
    const lacking = ['jq', 'claude', 'dev-shell', 'bun', 'install']
    expect(result.exitCode).toBe(1)
    for (const name of lacking) expect(line(result, name)).toMatch(/^missing/u)
    expect(result.stdout.trimEnd().split('\n').at(-1)).toContain(lacking.join(', '))
  })

  it('passes a machine without what only some fixtures need, naming what cannot run', async () => {
    const result = await doctor({
      without: [
        'bin/codex',
        'shell/godot',
        'pests-included/.evals/even-resort-clock',
        'pests-included/.evals/dev-menu-tickets/repo.git',
      ],
      files: { 'shell/unshare': '#!/bin/sh\nexit 1\n' },
    })
    expect(result.exitCode).toBe(0)
    for (const [name, gated] of [
      ['codex', '--harness codex'],
      ['godot', 'even-resort-clock'],
      ['namespaces', 'even-resort-clock'],
    ] as const) {
      expect(line(result, name)).toMatch(/^cannot/u)
      expect(line(result, name)).toContain(gated)
    }
    expect(result.stdout).toMatch(/^cannot\s+pests-included .*Cannot run: even-resort-clock$/mu)
    expect(result.stdout).toMatch(/^cannot\s+pests-included .*Cannot run: dev-menu-tickets$/mu)
  })

  it("passes a Mac with the pinned Bun in its dev shell, giving Codex's reason to refuse", async () => {
    const codex = `#!/bin/sh\n[ "$1" = exec ] || exit 0\necho '{"type":"error","message":"${REFUSED}"}'\nexit 1\n`
    const result = await doctor({
      files: {
        'bin/uname': version('Darwin'),
        'bin/bun': version('1.0.0'),
        'bin/codex': codex,
      },
      without: ['shell/unshare'],
    })
    expect(result.exitCode).toBe(0)
    expect(line(result, 'namespaces')).toMatch(/^n\/a/u)
    expect(line(result, 'bun')).toContain('nix develop')
    expect(line(result, 'codex')).toContain(REFUSED)
  })

  describe('the credential', () => {
    const unset = { CLAUDE_CODE_OAUTH_TOKEN: '' }

    it('is found in .env and never printed', async () => {
      const result = await doctor({
        env: unset,
        files: { 'skills/.env': `ANTHROPIC_API_KEY="${SECRET}"\n` },
      })
      expect(result.exitCode).toBe(0)
      expect(line(result, 'credential')).toContain('ANTHROPIC_API_KEY')
      expect(result.stdout + result.stderr).not.toContain(SECRET)
    })

    it('is missing when .env only names it, or holds it in a comment', async () => {
      const text = `CLAUDE_CODE_OAUTH_TOKEN=\nANTHROPIC_API_KEY=""\n# ANTHROPIC_API_KEY=${SECRET}\n`
      const result = await doctor({ env: unset, files: { 'skills/.env': text } })
      expect(result.exitCode).toBe(1)
      expect(line(result, 'credential')).toMatch(/^missing/u)
    })

    it("is missing in a worktree when only the main checkout's .env has it", async () => {
      const { 'skills/package.json': manifest = '', ...rest } = COMPLETE
      const inWorktree = Object.fromEntries(
        Object.entries(rest)
          .filter(([path]) => path.startsWith('skills/'))
          .map(([path, text]) => [path.replace('skills/', 'linked/'), text]),
      )
      const result = await doctor({
        checkout: 'linked',
        env: unset,
        files: {
          ...inWorktree,
          'linked/package.json': manifest,
          'skills/.env': `CLAUDE_CODE_OAUTH_TOKEN=${SECRET}\n`,
        },
      })
      expect(result.exitCode).toBe(1)
      expect(line(result, 'credential')).toContain('skills/.env')
      expect(line(result, 'pests-included')).toMatch(/^ok/u)
      expect(result.stdout).not.toContain(SECRET)
    })
  })
})
