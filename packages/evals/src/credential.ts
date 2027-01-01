import { access, readFile, symlink } from 'node:fs/promises'
import { join } from 'node:path'

import { z } from 'zod'

import { EvalsError } from './evals-error.ts'
import type { Harness } from './harness.ts'
import { parseLogin, secretsIn } from './login-secrets.ts'
import { type HoldsSecret, secretTest } from './secrets.ts'

/** The environment a harness would otherwise inherit. */
export type ParentEnv = Readonly<Record<string, string | undefined>>

/** A parent's login file, and the name the harness reads it by in its config directory. */
export interface Login {
  readonly source: string
  readonly name: string
}

/** How a run authenticates: credential variables passed through, or else the parent's login. */
export interface Credential {
  readonly vars: readonly string[]
  readonly login?: Login
}

/**
 * Reads a parent variable, counting an empty value as unset.
 *
 * @param env - The parent environment.
 * @param name - The variable.
 * @returns Its value, or undefined when unset or empty.
 */
function nonEmpty(env: ParentEnv, name: string): string | undefined {
  const value = env[name]
  return value === '' ? undefined : value
}

/**
 * Finds the harness's login file in the parent's config directory, where the harness itself
 * would look: its config variable, or else its directory under the parent's HOME.
 *
 * @param harness - The harness.
 * @param parentEnv - The parent environment.
 * @returns The login, or undefined when the harness has none or its file doesn't exist.
 */
async function parentLogin(harness: Harness, parentEnv: ParentEnv): Promise<Login | undefined> {
  const { loginFile, home } = harness
  const parentHome = nonEmpty(parentEnv, 'HOME')
  const configDir =
    nonEmpty(parentEnv, home.configVar) ??
    (parentHome === undefined ? undefined : join(parentHome, home.configDir))
  if (loginFile === undefined || configDir === undefined) return undefined
  const source = join(configDir, loginFile)
  const found = await access(source).then(
    () => true,
    () => false,
  )
  return found ? { source, name: loginFile } : undefined
}

/**
 * Picks the run's credential: any credential variable the parent sets, or else its login file.
 *
 * @param harness - The harness.
 * @param parentEnv - The parent environment.
 * @returns The credential.
 * @throws EvalsError `no-credential` when the parent has neither.
 */
export async function findCredential(harness: Harness, parentEnv: ParentEnv): Promise<Credential> {
  const vars = harness.credentialVars.filter((name) => nonEmpty(parentEnv, name) !== undefined)
  if (vars.length > 0) return { vars }
  const login = await parentLogin(harness, parentEnv)
  if (login !== undefined) return { vars, login }
  const orLogin = harness.loginFile === undefined ? '' : ` or a login in ${harness.loginFile}`
  throw new EvalsError(
    'no-credential',
    `${harness.name} needs one of ${harness.credentialVars.join(', ')}${orLogin}`,
  )
}

/**
 * Reads the secrets in a login the sandbox links to, as it stands now.
 *
 * @param harness - The harness.
 * @param login - The parent's login.
 * @returns Them.
 * @throws EvalsError `no-credential` when the file can't be read as a login.
 */
async function linkedSecrets(harness: Harness, login: Login): Promise<readonly string[]> {
  return secretsIn(
    parseLogin(harness.name, await readFile(login.source, 'utf8'), z.looseObject({})),
  )
}

/** A parent's login, as a sandbox was given it. */
interface PlacedLogin {
  readonly linked: boolean
  readonly env: Readonly<Record<string, string>>
  readonly secrets: readonly string[]
}

/**
 * Gives a sandbox the parent's login: in variables when the harness can make ones its CLI can't
 * renew it from, or else as a link to the parent's file.
 *
 * @param harness - The harness.
 * @param login - The parent's login.
 * @param configDir - The sandbox's config directory.
 * @returns Whether it is a link, the variables, and the secrets in it.
 */
async function placeLogin(harness: Harness, login: Login, configDir: string): Promise<PlacedLogin> {
  if (harness.unrenewableLogin === undefined) {
    await symlink(login.source, join(configDir, login.name))
    return { linked: true, env: {}, secrets: await linkedSecrets(harness, login) }
  }
  return {
    linked: false,
    ...harness.unrenewableLogin(await readFile(login.source, 'utf8')),
  }
}

/**
 * Refuses a harness that has nothing to authenticate with, before anything is asked of its CLI.
 *
 * @param harness - The harness.
 * @param parentEnv - The parent environment.
 * @throws EvalsError `no-credential` when the parent has no credential variable or login file.
 */
export async function assertCredential(harness: Harness, parentEnv: ParentEnv): Promise<void> {
  await findCredential(harness, parentEnv)
}

/** A credential where the agent's CLI finds it. */
export interface PlacedCredential {
  /** Whether the harness runs on the parent's login file, linked into the config directory. */
  readonly usesLogin: boolean
  /** The variables that sign the CLI in to the parent's login; none when it is linked or unused. */
  readonly env: Readonly<Record<string, string>>
  /**
   * Makes the test for the credentials the agent could read. Ask once it has ended: a linked login
   * can be renewed while it runs, so its file is read again, and the values it had at first count too.
   */
  readonly secretTest: () => Promise<HoldsSecret>
}

/**
 * Puts a run's credential where its CLI finds it: a login in the config directory or in variables.
 * The parent's own credential variables need no placing.
 *
 * @param from - The harness, its credential and the parent environment.
 * @param configDir - The sandbox's config directory.
 * @returns Whether it is a link to the parent's login, the variables that hold it otherwise, and how
 *   to make the test for its secrets.
 * @throws EvalsError `no-credential` when the login file can't be read as a login.
 */
export async function placeCredential(
  from: {
    readonly harness: Harness
    readonly credential: Credential
    readonly parentEnv: ParentEnv
  },
  configDir: string,
): Promise<PlacedCredential> {
  const { harness, credential, parentEnv } = from
  const { vars, login } = credential
  const { linked, env, secrets }: PlacedLogin =
    login === undefined
      ? { linked: false, env: {}, secrets: [] }
      : await placeLogin(harness, login, configDir)
  const values = vars.flatMap((name) => parentEnv[name] ?? [])
  return {
    usesLogin: linked,
    env,
    secretTest: async () => {
      const renewed = linked && login !== undefined ? await linkedSecrets(harness, login) : []
      return secretTest([...new Set([...values, ...secrets, ...renewed])])
    },
  }
}
