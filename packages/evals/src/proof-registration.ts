import { createHash } from 'node:crypto'
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { isDeepStrictEqual } from 'node:util'

import { z } from 'zod'

import { EvalsError } from './evals-error.ts'
import { toJson } from './run-record.ts'

const CASE_SCHEMA = z.strictObject({
  name: z.string(),
  /** The case's own registration, which holds its keep rule and run schedule. */
  registration: z.string(),
  /** What the condition's runs are made of, as `fingerprintOf` says it. */
  condition: z.string(),
  /** What the baseline's are. */
  baseline: z.string(),
})

const PROOF_SCHEMA = z.strictObject({
  condition: z.string(),
  baseline: z.string(),
  harness: z.string(),
  model: z.string(),
  effort: z.string(),
  registeredAt: z.string(),
  cases: z.array(CASE_SCHEMA),
})

/** A case of a proof. */
export type RegisteredCase = z.infer<typeof CASE_SCHEMA>

/** A proof as it was fixed before its first run: its cases, and what their runs are made of. */
export type RegisteredProof = z.infer<typeof PROOF_SCHEMA>

/** What tells one proof in a runs folder from another: who is compared, and on what. */
export type ProofKind = Omit<RegisteredProof, 'registeredAt' | 'cases'>

/**
 * Fingerprints which cases a proof has, in any order, each with all that its registration fixes. Each
 * of its runs records this, so an edited registration doesn't fit the runs made under the first.
 *
 * @param cases - The cases.
 * @returns A SHA-256 hex digest.
 */
export function poolDigest(
  cases: readonly Pick<RegisteredCase, 'name' | 'registration'>[],
): string {
  const members = cases.map(({ name, registration }) => `${name} ${registration}`).toSorted()
  return createHash('sha256').update(members.join('\n')).digest('hex')
}

/**
 * Names the file a proof is registered in.
 *
 * @param runsDir - The folder of runs.
 * @param kind - Which proof.
 * @returns The path.
 */
function proofFile(runsDir: string, kind: ProofKind): string {
  const { condition, baseline, harness, model, effort } = kind
  const name = `proof-${condition}-vs-${baseline}-${harness}-${model}-${effort}`
  return join(runsDir, `${name.replaceAll(/[^\w.+-]/gu, '-')}.json`)
}

/**
 * Reads every proof registered in a folder of runs.
 *
 * @param runsDir - The folder, which may not exist.
 * @returns The proofs.
 */
async function proofsIn(runsDir: string): Promise<RegisteredProof[]> {
  const names = await readdir(runsDir).catch(() => [])
  const files = names.filter((name) => name.startsWith('proof-') && name.endsWith('.json'))
  return Promise.all(
    files.map(async (name) =>
      PROOF_SCHEMA.parse(JSON.parse(await readFile(join(runsDir, name), 'utf8'))),
    ),
  )
}

/**
 * Finds a proof's registration.
 *
 * @param runsDir - The folder of runs.
 * @param kind - Which proof.
 * @returns The registration, or undefined when there is none.
 */
export async function readProof(
  runsDir: string,
  kind: ProofKind,
): Promise<RegisteredProof | undefined> {
  const { condition, baseline, harness, model, effort } = kind
  const wanted = { condition, baseline, harness, model, effort }
  const proofs = await proofsIn(runsDir)
  return proofs.find(({ registeredAt: _at, cases: _cases, ...of }) => isDeepStrictEqual(of, wanted))
}

/**
 * Says how a proof differs from its registration.
 *
 * @param registered - The registration.
 * @param cases - The cases as they stand, in any order.
 * @returns The difference, or null when there is none.
 */
export function changedSince(
  registered: RegisteredProof,
  cases: readonly RegisteredCase[],
): string | null {
  const before = new Map(registered.cases.map((each) => [each.name, each]))
  const now = new Set(cases.map(({ name }) => name))
  const differing = (field: keyof RegisteredCase): string[] =>
    cases
      .filter((each) => {
        const was = before.get(each.name)
        return was !== undefined && was[field] !== each[field]
      })
      .map(({ name }) => name)
  const parts = [
    ['without', [...before.keys()].filter((name) => !now.has(name))],
    ['with the new', cases.map(({ name }) => name).filter((name) => !before.has(name))],
    ['under another task, rule, schedule or checks in', differing('registration')],
    ['with other skills, tools or harness version for the condition in', differing('condition')],
    ['with other skills, tools or harness version for the baseline in', differing('baseline')],
  ] as const
  const said = parts.flatMap(([what, names]) =>
    names.length === 0 ? [] : [`${what} ${names.join(', ')}`],
  )
  return said.length === 0 ? null : said.join('; ')
}

/** The runs already in the folder when a proof starts, by folder. */
export interface RunsBefore {
  readonly condition: readonly string[]
  readonly baseline: readonly string[]
}

/**
 * Finds a run whose result could have picked an unregistered proof's cases. A baseline run made for
 * another condition's proof of the same cases couldn't: the cases were fixed before it.
 *
 * @param proof - The proof.
 * @param before - The runs already there.
 * @param others - The proofs registered there.
 * @returns The run's folder, or undefined when there is none.
 */
function telling(
  proof: RegisteredProof,
  before: RunsBefore,
  others: readonly RegisteredProof[],
): string | undefined {
  const { baseline, harness, model, effort } = proof
  const shares = others.some(
    (other) =>
      isDeepStrictEqual(
        [other.baseline, other.harness, other.model, other.effort],
        [baseline, harness, model, effort],
      ) &&
      changedSince(
        other,
        proof.cases.map((each) => {
          const was = other.cases.find(({ name }) => name === each.name)
          return { ...each, condition: was?.condition ?? each.condition }
        }),
      ) === null,
  )
  return before.condition[0] ?? (shares ? undefined : before.baseline[0])
}

/**
 * Registers a proof before its first run, or holds it to the registration it has.
 *
 * @param runsDir - The folder of runs.
 * @param proof - The proof as it stands.
 * @param before - The runs of its cases already there.
 * @throws EvalsError `not-registered` when it differs from its registration, or has none and would
 *   join runs whose results could have picked its cases.
 */
export async function registerProof(
  runsDir: string,
  proof: RegisteredProof,
  before: RunsBefore,
): Promise<void> {
  const registered = await readProof(runsDir, proof)
  if (registered !== undefined) {
    const change = changedSince(registered, proof.cases)
    if (change === null) return
    throw new EvalsError(
      'not-registered',
      `this proof was registered at ${registered.registeredAt} and is now ${change}. Restore it, or prove in another runs folder`,
    )
  }
  const seen = telling(proof, before, await proofsIn(runsDir))
  if (seen !== undefined) {
    throw new EvalsError(
      'not-registered',
      `${seen} was made before this proof was registered, so its result could have picked the cases: prove in another runs folder`,
    )
  }
  await mkdir(runsDir, { recursive: true })
  // Never over another's: of two proofs started at once, one registers.
  await writeFile(proofFile(runsDir, proof), toJson(proof), { flag: 'wx' })
}
