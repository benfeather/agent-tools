import { readFile } from 'node:fs/promises'
import { basename, join, resolve } from 'node:path'
import { isDeepStrictEqual } from 'node:util'

import { z } from 'zod'

import { BEHAVIOUR_COUNTS_SCHEMA, type BehaviourCount } from './behaviour-count.ts'
import { digestFiles, digestScripts, isDir } from './check-files.ts'
import { EvalsError } from './evals-error.ts'
import type { Exec } from './exec.ts'
import { decidedByChecks, KEEP_RULE_SCHEMA, type KeepRule } from './keep-rule.ts'
import { readThread, type Thread } from './thread.ts'

/** The fixture's folders, by role. */
const FIXTURE_DIRS = {
  /** Stub tools put first on the agent's `PATH`, such as a fake `gh`. */
  bin: 'bin',
  /** Scripts the checks run, fixed with the checks before the first run. */
  checks: 'checks',
} as const

/** A command run in the worktree after the agent finishes; exit 0 passes. */
export interface CommandCheck {
  readonly name: string
  readonly run: string
}

/** Yes-or-no questions a grader is asked about a text the agent left; a yes to each passes. */
export type AskedCheck = {
  readonly name: string
  readonly ask: readonly string[]
} & (
  | {
      /** The text's file in the worktree, or a glob pattern for several, read as one. */
      readonly of: string
    }
  | {
      /** The text is the agent's final reply. */
      readonly ofReply: true
    }
)

/** How one thing about a run's outcome is told: by a command, or by asking. */
export type Check = CommandCheck | AskedCheck

/** A task replayed in a repo: where to start, what to ask, and how to check the result. */
export interface Fixture {
  /** The fixture folder's name. */
  readonly name: string
  /** The fixture folder, as an absolute path; checks see it, the agent never does. */
  readonly dir: string
  /** Anything `git clone` accepts: a repo folder or a bundle, as an absolute path. */
  readonly repo: string
  /** The commit the run starts from. */
  readonly commit: string
  /** The prompt the agent gets, verbatim: the next message of the thread, when there is one. */
  readonly prompt: string
  /** What was said and done before the prompt, or undefined when it opens the thread. */
  readonly thread: Thread | undefined
  /** The model calls the agent may make, or undefined for no cap. */
  readonly maxCalls: number | undefined
  /** The fixture's stub tools folder, or undefined when it ships none. */
  readonly bin: string | undefined
  readonly checks: readonly Check[]
  /** A digest of each file in the checks folder or behind its links that git doesn't ignore, by path relative to it. */
  readonly checkFiles: Readonly<Record<string, string>>
  /** The behaviours counted in each run, apart from its score; often none. */
  readonly counts: readonly BehaviourCount[]
  /** What the grader judges by, verbatim; fixed before the first run. */
  readonly rubric: string
  /** Whether the grader is shown each run's final reply and commands beside its diff; fixed before the first run. */
  readonly graderSeesRun: boolean
  /**
   * What a built condition's instructions say in place of the shared ones, or undefined to keep
   * those; fixed before the first run.
   */
  readonly headlessLine: string | undefined
  /** How the scorecard decides keep or cut; fixed before the first run. */
  readonly keep: KeepRule
}

const ASKED = { name: z.string().min(1), ask: z.array(z.string().min(1)).min(1) }

const SCHEMA = z
  .strictObject({
    repo: z.string().min(1),
    commit: z.string().regex(/^[0-9a-f]{40}$/u, 'a full commit id'),
    checks: z.array(
      z.union([
        z.strictObject({ name: z.string().min(1), run: z.string().min(1) }),
        z.strictObject({ ...ASKED, of: z.string().min(1) }),
        z.strictObject({ ...ASKED, ofReply: z.literal(true) }),
      ]),
    ),
    counts: BEHAVIOUR_COUNTS_SCHEMA.default([]),
    keep: KEEP_RULE_SCHEMA,
    graderSeesRun: z.boolean().default(false),
    headlessLine: z.string().optional(),
    maxCalls: z.int().min(1).optional(),
  })
  .refine(({ keep, checks }) => !decidedByChecks(keep) || checks.length > 0, {
    error: 'a keep decided by checks needs at least one',
  })
  .refine(({ keep, checks }) => !decidedByChecks(keep) || !checks.some((check) => 'ask' in check), {
    error:
      'an asked check puts its question to a grader, so it can\'t be in a case decided by checks: make it a command, or say "by": "grader"',
  })

/**
 * Digests a fixture's check scripts: with their executable bits where its keep rule says who
 * decides, and without in an older fixture, whose registration they would change.
 *
 * @param root - The fixture folder.
 * @param keep - Its keep rule.
 * @param exec - Runs git.
 * @returns The digests, by path relative to the checks folder.
 */
function digestChecks(root: string, keep: KeepRule, exec: Exec): Promise<Record<string, string>> {
  const digest = keep.by === undefined ? digestFiles : digestScripts
  return digest(join(root, FIXTURE_DIRS.checks), exec)
}

/**
 * Reads a fixture folder: `fixture.json` (repo, commit, checks, behaviour counts, keep rule, whether the
 * grader sees the runs, its headless line, its cap on model calls), `prompt.md`, `rubric.md` (optional where the checks decide), and the optional
 * `thread.json`, `bin/` and `checks/` folders.
 * The repo path is resolved against the folder.
 *
 * @param dir - The fixture folder.
 * @param exec - Runs git, to leave out the files it ignores in the checks folder.
 * @returns The fixture.
 * @throws EvalsError `bad-fixture` when a file is missing or `fixture.json` is invalid.
 */
export async function loadFixture(dir: string, exec: Exec): Promise<Fixture> {
  const root = resolve(dir)
  try {
    const [json, prompt, rubric, thread, hasBin] = await Promise.all([
      readFile(join(root, 'fixture.json'), 'utf8'),
      readFile(join(root, 'prompt.md'), 'utf8'),
      readFile(join(root, 'rubric.md'), 'utf8').catch(() => undefined),
      readThread(root),
      isDir(join(root, FIXTURE_DIRS.bin)),
    ])
    const { repo, ...stated } = SCHEMA.parse(JSON.parse(json))
    const checkFiles = await digestChecks(root, stated.keep, exec)
    if (rubric === undefined && !decidedByChecks(stated.keep)) {
      throw new Error('a grader needs rubric.md to judge by')
    }
    return {
      ...stated,
      name: basename(root),
      dir: root,
      repo: resolve(root, repo),
      prompt,
      thread,
      bin: hasBin ? join(root, FIXTURE_DIRS.bin) : undefined,
      checkFiles,
      rubric: rubric ?? '',
      headlessLine: stated.headlessLine,
      maxCalls: stated.maxCalls,
    }
  } catch (error) {
    throw new EvalsError('bad-fixture', `${dir} is not a valid fixture`, { cause: error })
  }
}

/**
 * Refuses a fixture whose check scripts were edited since it was read, as during a long run:
 * what they find would be recorded under a registration they don't have.
 *
 * @param fixture - The fixture as it was read.
 * @param exec - Runs git.
 * @throws EvalsError `not-registered` when they were.
 */
export async function assertScriptsUnchanged(fixture: Fixture, exec: Exec): Promise<void> {
  const now = await digestChecks(fixture.dir, fixture.keep, exec)
  if (!isDeepStrictEqual(now, fixture.checkFiles)) {
    throw new EvalsError(
      'not-registered',
      `${fixture.name}'s check scripts changed since the fixture was read, so its checks did not run`,
    )
  }
}
