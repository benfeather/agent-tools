import { mkdir, mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'

import { afterEach, describe, expect, it } from 'vitest'

import { buildSandbox } from '../src/build-sandbox.ts'
import { grok } from '../src/harnesses/grok.ts'
import { withoutRefreshToken } from '../src/harnesses/grok-login.ts'
import { loadGreet } from './harness-fixtures.ts'

describe('buildSandbox for grok on a login', () => {
  let root = ''

  afterEach(async () => {
    await rm(root, { recursive: true, force: true })
  })

  it('gives a login of its own that Grok can’t renew, and leaves the parent’s as it was', async () => {
    root = await mkdtemp(join(tmpdir(), 'evals-grok-'))
    const parentFile = join(root, 'parent', 'auth.json')
    const login = { key: 'access', expires_at: '2027-03-01', coding_data_retention_opt_out: true }
    const parentLogin = JSON.stringify({ server: { ...login, refresh_token: 'renews' } })
    await mkdir(join(root, 'parent'))
    await writeFile(parentFile, parentLogin)
    const { condition } = await loadGreet()
    const { env, usesLogin } = await buildSandbox({
      condition,
      harness: grok,
      dir: join(root, 'home'),
      parentEnv: { PATH: '/usr/bin', GROK_HOME: join(root, 'parent') },
      shell: { bin: undefined, vars: {} },
    })
    const ownFile = join(env['GROK_HOME'] ?? '', 'auth.json')
    expect(JSON.parse(await readFile(ownFile, 'utf8'))).toEqual({ server: login })
    expect((await stat(ownFile)).mode & 0o777).toBe(0o600)
    expect((await stat(dirname(ownFile))).mode & 0o777).toBe(0o700)
    expect((await stat(join(root, 'home'))).mode & 0o777).toBe(0o700)
    await writeFile(ownFile, 'rewritten')
    expect(await readFile(parentFile, 'utf8')).toBe(parentLogin)
    expect(usesLogin).toBe(false)
  })

  it('never quotes a login it can’t read', () => {
    const read = (): unknown => withoutRefreshToken('{"server": made-up-access-token}')
    expect(read).toThrow(expect.objectContaining({ reason: 'no-credential' }))
    expect(read).not.toThrow(/made-up/u)
  })
})
