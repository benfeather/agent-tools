import { cp, mkdtemp, rename, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'

import { afterEach, beforeEach } from 'vitest'

import type { Harness } from '../src/harness.ts'
import { proveCommand, type ProveFlags, type ProveReach } from '../src/prove-command.ts'
import { EMPTY_TRANSCRIPT } from '../src/transcript.ts'
import { fakeHarness } from './fake-harness.ts'
import { greetContext, steppedClock } from './greet-run.ts'
import { CONDITIONS, greetWith } from './harness-fixtures.ts'

/** The condition every proof here is of. */
const STYLE = join(CONDITIONS, 'greeting-style')

let work = ''
let clock = steppedClock()
/** What the agent's CLI says its version is. */
let cli = 'agent 1.0'

/** Gives each test of a file its own folder, clock and CLI version. */
export function useProofs(): void {
  beforeEach(async () => {
    work = await mkdtemp(join(tmpdir(), 'evals-prove-'))
    clock = steppedClock()
    cli = 'agent 1.0'
  })
  afterEach(async () => {
    await rm(work, { recursive: true, force: true })
  })
}

/**
 * Finds a path in the test's own folder.
 *
 * @param path - The path within it.
 * @returns The whole path.
 */
export function inWork(path: string): string {
  return join(work, path)
}

/** Upgrades the agent's CLI. */
export function upgradeCli(): void {
  cli = 'agent 1.1'
}

/**
 * Copies the condition, with other instructions where they are given.
 *
 * @param path - Where to, in the test's own folder.
 * @param instructions - The copy's instructions, or undefined for the same.
 * @returns The copy.
 */
export async function copyStyle(path: string, instructions?: string): Promise<string> {
  const copy = inWork(path)
  await cp(STYLE, copy, { recursive: true })
  if (instructions !== undefined) await Bun.write(join(copy, 'AGENTS.md'), instructions)
  return copy
}

/**
 * A harness whose agent changes the greeting only where a shell test holds, after noting its run in
 * the work folder's `made` file, so the test can read how many there were.
 *
 * @param test - The test, which may read `$made`, the runs so far, this one included.
 * @returns The harness.
 */
export function changingWhen(test: string): Harness {
  const script = `
    echo run >> "$1"
    made=$(wc -l < "$1")
    if ${test}; then echo "# changed" >> greet.sh; fi`
  return {
    ...fakeHarness,
    command: () => ['sh', '-c', script, 'agent', join(work, 'made')],
    parseTranscript: () => ({ ...EMPTY_TRANSCRIPT, completed: true, costUsd: 0.25 }),
  }
}

/** An agent the skill makes change the greeting, every time. */
export const HAS_SKILL = '[ -d "$HOME/.agents/skills" ] && [ -n "$(ls "$HOME/.agents/skills")" ]'

/**
 * Writes a case its checks decide: whether the agent changed anything.
 *
 * @param name - The case's name.
 * @param fields - What else its `fixture.json` says.
 * @param set - The folder of cases it goes in, so that two can share a name.
 * @returns Its folder.
 */
export async function caseOf(name: string, fields: object = {}, set = 'cases'): Promise<string> {
  const { dir } = await greetWith(join(work, set), {
    checks: [{ name: 'changed it', run: 'test -s "$EVALS_RUN/diff.patch"' }],
    keep: { baseline: 'none', margin: 0.25, by: 'checks' },
    ...fields,
  })
  const named = join(dirname(dir), name)
  await rename(dir, named)
  return named
}

/**
 * Runs commands for real, but for asking the agent's CLI its version.
 *
 * @param command - The command.
 * @param options - Its options.
 * @returns How it ended.
 */
const versioned: ProveReach['context']['exec'] = (command, options) =>
  command[1] === '--version'
    ? Promise.resolve({ exitCode: 0, stdout: cli, stderr: '' })
    : greetContext.exec(command, options)

/**
 * Counts the runs every proof of a test has made.
 *
 * @returns How many.
 */
export async function runsMade(): Promise<number> {
  const made = Bun.file(join(work, 'made'))
  return (await made.exists()) ? (await made.text()).trim().split('\n').length : 0
}

/**
 * Proves the greeting style against no skills on one case, whose agent is a script.
 *
 * @param dir - The case.
 * @param harness - The agent's harness.
 * @param flags - Flags besides those.
 * @param seal - The machine's seal; by default one that hides nothing.
 * @returns The report, the lines notified and the number of runs made so far.
 */
export async function proving(
  dir: string,
  harness: Harness,
  flags: Partial<ProveFlags> = {},
  seal: ProveReach['context']['seal'] = ({ exec }) => Promise.resolve({ exec }),
): Promise<{ readonly report: string; readonly lines: readonly string[]; readonly made: number }> {
  const lines: string[] = []
  const { report } = await proveCommand(
    { cases: dir, condition: STYLE, runs: join(work, 'runs'), plant: [], lean: false, ...flags },
    {
      context: { ...greetContext, now: clock, seal, exec: versioned },
      harnessNamed: () => harness,
      notify: (line) => {
        lines.push(line)
      },
    },
  )
  return { report, lines, made: await runsMade() }
}
