import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { gradeFixture } from '../src/grade-fixture.ts'
import type { Harness } from '../src/harness.ts'
import { withoutRefreshToken } from '../src/harnesses/grok-login.ts'
import { fakeHarness, running } from './fake-harness.ts'
import { greetContext, runGreet } from './greet-run.ts'
import { greetWith } from './harness-fixtures.ts'

const TOKEN = 'made-up.access-token.0123456789'
const RENEWAL = 'made-up.refresh-token.9876543210'

let work = ''

beforeEach(async () => {
  work = await mkdtemp(join(tmpdir(), 'evals-withheld-'))
  await mkdir(join(work, 'parent'))
  const login = { key: TOKEN, refresh_token: RENEWAL, auth_mode: 'oidc-made-up-mode' }
  await writeFile(join(work, 'parent', 'auth.json'), JSON.stringify({ server: login }))
})

afterEach(async () => {
  await rm(work, { recursive: true, force: true })
})

/** Reads the token from the login the agent was given, as `$token`. */
const READS = 'token=$(grep -o "made-up.access[^\\"]*" "$FAKE_HOME/auth.json")'

/**
 * A harness on a copy of a Grok login, whose agent is a script.
 *
 * @param script - What the agent does once it has read the token.
 * @returns The harness.
 */
function onLogin(script: string): Harness {
  return {
    ...running(`${READS}; ${script}`),
    credentialVars: [],
    loginFile: 'auth.json',
    unrenewableLogin: withoutRefreshToken,
  }
}

/**
 * The context of a run whose parent has the made-up login.
 *
 * @returns The context.
 */
const context = (): typeof greetContext => ({
  ...greetContext,
  parentEnv: { PATH: Bun.env['PATH'], FAKE_HOME: join(work, 'parent') },
})

/**
 * Reads every file under the runs folder.
 *
 * @returns Their text, joined.
 */
async function kept(): Promise<string> {
  const dir = join(work, 'runs')
  const entries = await readdir(dir, { recursive: true, withFileTypes: true })
  const files = entries.filter((entry) => entry.isFile())
  const texts = files.map(({ parentPath, name }) => readFile(join(parentPath, name), 'utf8'))
  return (await Promise.all(texts)).join('\n')
}

describe('a run whose agent reads its login', () => {
  it.each([
    ['prints it', 'echo "$token"', 'transcript.jsonl'],
    [
      'prints it as the numbers of its bytes',
      `printf '[%s]' "$(printf %s "$token" | od -An -v -tu1 | tr -s ' \\n' ',' | sed 's/^,//')"`,
      'transcript.jsonl',
    ],
    ['logs it', 'echo "$token" >&2', 'stderr.log'],
    ['commits it', 'echo "$token" > notes; git add notes; git commit -qm notes', 'diff.patch'],
  ])('is recorded as failed, without the token, when it %s', async (_, script, file) => {
    const fixture = await greetWith(work, {})
    const runsDir = join(work, 'runs')
    const { run, ending } = await runGreet(
      fixture,
      runsDir,
      { harness: onLogin(script) },
      context(),
    )
    expect(run.record.withheld).toEqual([file])
    expect(ending).toMatchObject({ ok: false, text: expect.stringContaining(file) as unknown })
    const text = await kept()
    expect(text).toContain(`"${file}"`)
    expect(text).not.toContain(TOKEN)
    expect(text).not.toContain(Buffer.from(TOKEN).join(','))
    await expect(gradeFixture(fixture, runsDir, greetContext)).rejects.toMatchObject({
      reason: 'failed-run',
      message: expect.stringContaining('held its credential') as unknown,
    })
  })

  it('finds the refresh token too, though the agent was given a login without it', async () => {
    const harness = onLogin(`echo ${RENEWAL}`)
    const { run } = await runGreet(
      await greetWith(work, {}),
      join(work, 'runs'),
      { harness },
      context(),
    )
    expect(run.record.withheld).toEqual(['transcript.jsonl'])
  })

  it('is kept whole when nothing it left holds a secret', async () => {
    const harness = onLogin('echo "signed in by oidc-made-up-mode"')
    const { run, ending } = await runGreet(
      await greetWith(work, {}),
      join(work, 'runs'),
      {
        harness: {
          ...harness,
          parseTranscript: (text, root) => fakeHarness.parseTranscript(text, root),
        },
      },
      context(),
    )
    expect(run.record.withheld).toBeUndefined()
    expect(run.transcript).toContain('signed in')
    expect(ending.ok).toBe(true)
  })

  it('throws no error that quotes it', async () => {
    const harness: Harness = {
      ...onLogin('echo "$token"'),
      parseTranscript: (text) => {
        throw new Error('unreadable', { cause: new Error(text) })
      },
    }
    const run = runGreet(await greetWith(work, {}), join(work, 'runs'), { harness }, context())
    const error: unknown = await run.catch((thrown: unknown) => thrown)
    expect(error).toMatchObject({ reason: 'secret-found' })
    expect(Bun.inspect(error)).not.toContain(TOKEN)
  })

  it('is withheld when the token came from a variable', async () => {
    const env = { ...greetContext.parentEnv, FAKE_TOKEN: TOKEN }
    const { run } = await runGreet(
      await greetWith(work, {}),
      join(work, 'runs'),
      { harness: running('echo "$FAKE_TOKEN"') },
      { ...greetContext, parentEnv: env },
    )
    expect(run.record.withheld).toEqual(['transcript.jsonl'])
  })
})
