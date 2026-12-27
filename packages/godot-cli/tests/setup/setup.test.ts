import { chmodSync, existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { afterEach, expect } from 'vitest'

import { loadOperations } from '../../src/registry.ts'
import { fakeEngine } from '../support/fake-engine.ts'
import { fakes } from '../support/fakes.ts'
import { defined, fixture, inIsolation } from '../support/fixtures.ts'
import { inProcess } from '../support/in-process.ts'

await loadOperations()

const fixtures: { close: () => void }[] = []
afterEach(() => {
  for (const f of fixtures.splice(0)) f.close()
})

// A fresh checkout whose Bun lockfile is binary and whose LFS pull fails, with a fake bun and
// git-lfs that note each call; returns where bun's calls go and the environment that runs them.
function freshCheckout() {
  const f = fixture({
    '.gitattributes': '*.glb filter=lfs diff=lfs merge=lfs -text\n',
    'bun.lockb': 'binary lockfile',
    'package.json': '{}',
    'project.godot': 'config_version=5\n',
  })
  fixtures.push(f)
  const fake = fakes()
  fixtures.push(fake)
  const sh = defined(Bun.which('sh'), 'sh')
  const calls = join(fake.dir, 'bun.log')
  writeFileSync(join(fake.bin, 'bun'), `#!${sh}\necho "$*" >>${calls}\n`)
  writeFileSync(join(fake.bin, 'git-lfs'), `#!${sh}\necho 'lfs: network down' >&2\nexit 1\n`)
  for (const tool of ['bun', 'git-lfs']) chmodSync(join(fake.bin, tool), 0o755)
  const env = fake.env({
    CLAUDE_CODE_REMOTE: 'true',
    PATH: `${fake.bin}:${defined(fake.env()['PATH'], 'PATH')}`,
  })
  return { root: f.ws.root, calls, env }
}

inIsolation(
  'setup installs packages from a binary bun.lockb, before an LFS pull that can fail',
  async () => {
    const { root, calls, env } = freshCheckout()
    const result = await inProcess(root, 'setup', {}, env)
    expect(result.error?.message).toContain('git exited')
    expect(existsSync(calls)).toBe(true)
    expect(readFileSync(calls, 'utf8')).toContain('install --frozen-lockfile')
  },
)

inIsolation(
  "setup allows the checkout's direnv, pulls its LFS files, and names what its import changed beyond the cache",
  async () => {
    const f = fixture({
      '.envrc': 'use flake\n',
      '.gitattributes': '*.glb filter=lfs diff=lfs merge=lfs -text\n',
      'project.godot': 'config_version=5\n',
      'art/a.png': 'png',
      'art/a.png.import': '[remap]\ndest_files=["res://art/a.res"]\n',
    })
    fixtures.push(f)
    const fake = fakes()
    fixtures.push(fake)
    const sh = defined(Bun.which('sh'), 'sh')
    const calls = join(fake.dir, 'calls.log')
    for (const tool of ['direnv', 'git-lfs']) {
      writeFileSync(join(fake.bin, tool), `#!${sh}\necho "${tool} $*" >>${calls}\n`)
      chmodSync(join(fake.bin, tool), 0o755)
    }
    const env = fake.env({
      CLAUDE_CODE_REMOTE: 'true',
      GODOT: fakeEngine(f.ws.root),
      PATH: `${fake.bin}:${defined(fake.env()['PATH'], 'PATH')}`,
    })
    const result = await inProcess(f.ws.root, 'setup', {}, env)
    expect(result.error).toBeNull()
    expect(readFileSync(calls, 'utf8')).toMatch(
      /^direnv allow \.\ngit-lfs install --local\ngit-lfs pull\n$/u,
    )
    expect(result.data).toMatchObject({ alsoChanged: ['art/a.res'] })
  },
)
