import { cp, mkdir, mkdtemp, realpath, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'

import { type AgentShell, writeAgentShell } from './agent-shell.ts'
import { findCredential, placeCredential, type PlacedCredential } from './credential.ts'
import type { Exec } from './exec.ts'
import type { TreeDigest } from './digest-tree.ts'
import { digestStaged } from './fingerprint.ts'
import type { Harness } from './harness.ts'
import type { Condition } from './load-condition.ts'

/** Parent variables a run keeps: what finds programs, sets the locale and reaches TLS roots. */
const KEPT_VARS = [
  'PATH',
  'LANG',
  'LC_ALL',
  'LC_CTYPE',
  'TERM',
  'TMPDIR',
  'USER',
  'LOGNAME',
  'SHELL',
  'SSL_CERT_FILE',
  'NIX_SSL_CERT_FILE',
]

/** How long a harness's settle probe may run. */
const PROBE_TIMEOUT_MS = 60 * 1000

/** Files by path relative to a HOME. */
export type HomeFiles = Readonly<Record<string, string>>

/** A HOME holding only a condition, and the environment that points a harness at it. */
export interface Sandbox extends PlacedCredential {
  readonly home: string
  /** Where the condition's skills sit, as the agent sees them. */
  readonly skillsRoot: string
  /** The agent's whole environment. */
  readonly env: Readonly<Record<string, string>>
  /** A digest of each skill and stub tool file it holds, taken before the agent could change one. */
  readonly staged: TreeDigest
}

/** What a sandbox is built from. */
export interface SandboxRequest {
  readonly condition: Condition
  readonly harness: Harness
  /** An empty or missing folder to build the sandbox in. */
  readonly dir: string
  /** The environment the harness would otherwise inherit. */
  readonly parentEnv: Readonly<Record<string, string | undefined>>
  /** The stub tools and variables the agent's shell gets. */
  readonly shell: AgentShell
  /** The harness's fixed files, as {@link settleFiles} returns them; its `home.files` when omitted. */
  readonly files?: HomeFiles
}

/**
 * Picks the parent variables a run keeps, plus any named.
 *
 * @param parentEnv - The parent environment.
 * @param extra - More variables to keep, such as credentials.
 * @returns The kept variables that are set.
 */
export function keptVars(
  parentEnv: SandboxRequest['parentEnv'],
  extra: readonly string[],
): Record<string, string> {
  return Object.fromEntries(
    [...KEPT_VARS, ...extra].flatMap((name) => {
      const value = parentEnv[name]
      return value === undefined ? [] : [[name, value] as const]
    }),
  )
}

/**
 * Writes files into a HOME, making their folders.
 *
 * @param home - The HOME.
 * @param files - The files, by path relative to it.
 */
async function writeHomeFiles(home: string, files: HomeFiles): Promise<void> {
  await Promise.all(
    Object.entries(files).map(async ([path, text]) => {
      await mkdir(dirname(join(home, path)), { recursive: true })
      await writeFile(join(home, path), text)
    }),
  )
}

/**
 * Settles the harness's fixed files against the installed CLI: its `settle` probe runs in a
 * scratch HOME holding only `home.files`, with the parent's tools but no credential, so what the
 * CLI reports loading there is its own.
 *
 * @param harness - The harness.
 * @param skills - The condition's skills, which must stay on.
 * @param parentEnv - The environment the harness would otherwise inherit.
 * @param exec - Runs the probe.
 * @returns The fixed files a sandbox gets; `home.files` when the harness has no `settle`.
 * @throws EvalsError `no-credential` when the parent has no credential for the harness, before
 * any probe runs, or `bad-condition` when the defaults can't be switched off without one of the
 * skills.
 */
export async function settleFiles(
  harness: Harness,
  skills: readonly string[],
  parentEnv: SandboxRequest['parentEnv'],
  exec: Exec,
): Promise<HomeFiles> {
  await findCredential(harness, parentEnv)
  if (harness.settle === undefined) return harness.home.files
  const home = await realpath(await mkdtemp(join(tmpdir(), 'evals-probe-')))
  try {
    const layout = harness.home
    await mkdir(join(home, layout.configDir), { recursive: true })
    await writeHomeFiles(home, layout.files)
    const env = {
      ...keptVars(parentEnv, []),
      ...harness.env,
      HOME: home,
      [layout.configVar]: join(home, layout.configDir),
    }
    return await harness.settle(
      (command) => exec(command, { cwd: home, env, timeoutMs: PROBE_TIMEOUT_MS }),
      skills,
    )
  } finally {
    await rm(home, { recursive: true, force: true })
  }
}

/**
 * Builds a HOME holding only the condition's skills and instructions, laid out where the
 * harness reads them, and an environment that keeps the parent's tools and credential but
 * none of its config, session or HOME. Skills are copied with symlinks resolved, so every
 * path the agent opens lies inside the sandbox. With no credential variable set, the parent's
 * login file is linked into the config directory, so a refresh writes back to it, or given in
 * variables the CLI can't renew it from. The agent's shell gets the stub tools first on `PATH` and the
 * variables, through the login files and the harness's env file variable.
 *
 * @param request - The condition, harness, folder and parent environment.
 * @returns The sandbox.
 * @throws EvalsError `no-credential` when the parent has no credential variable or login file.
 */
export async function buildSandbox(request: SandboxRequest): Promise<Sandbox> {
  const { condition, harness, dir, parentEnv, shell, files = harness.home.files } = request
  const credential = await findCredential(harness, parentEnv)
  await mkdir(dir, { recursive: true, mode: 0o700 })
  const home = await realpath(dir)
  const layout = harness.home
  const skillsRoot = join(home, layout.skillsDir)
  await mkdir(join(home, layout.configDir), { recursive: true, mode: 0o700 })
  await mkdir(skillsRoot, { recursive: true })
  await Promise.all([
    ...condition.skills.map((skill) =>
      cp(join(condition.skillsDir, skill), join(skillsRoot, skill), {
        recursive: true,
        dereference: true,
      }),
    ),
    writeHomeFiles(home, { ...files, [layout.instructionsFile]: condition.instructions }),
  ])
  const placed = await placeCredential(
    { harness, credential, parentEnv },
    join(home, layout.configDir),
  )
  const setup = await writeAgentShell(home, shell, parentEnv['PATH'])
  const env = {
    ...keptVars(parentEnv, credential.vars),
    ...harness.env,
    ...placed.env,
    ...setup.env,
    HOME: home,
    [layout.configVar]: join(home, layout.configDir),
    ...(harness.envFileVar === undefined ? {} : { [harness.envFileVar]: setup.envFile }),
  }
  const staged = await digestStaged({
    skillsDir: skillsRoot,
    skills: condition.skills,
    bin: setup.bin,
  })
  return { ...placed, home, skillsRoot, env, staged }
}
