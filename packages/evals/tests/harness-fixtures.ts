import { cp, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

import { type Exec, spawnExec } from '../src/exec.ts'
import { type Condition, loadCondition } from '../src/load-condition.ts'
import { type Fixture, loadFixture } from '../src/load-fixture.ts'
import type { HostState } from '../src/run-record.ts'
import type { Seal } from '../src/seal.ts'

/** The harness fixtures this package ships: task fixtures and conditions. */
export const FIXTURES = join(import.meta.dirname, '../fixtures')

/** Task fixtures, one folder each. */
export const TASKS = join(FIXTURES, 'tasks')

/** Conditions, one folder each. */
export const CONDITIONS = join(FIXTURES, 'conditions')

/**
 * Loads the synthetic greet task and the one-skill condition it is run under.
 *
 * @returns The fixture and condition.
 */
export async function loadGreet(): Promise<{ fixture: Fixture; condition: Condition }> {
  const [fixture, condition] = await Promise.all([
    loadFixture(join(TASKS, 'synthetic-greet'), spawnExec),
    loadCondition(join(CONDITIONS, 'greeting-style')),
  ])
  return { fixture, condition }
}

/**
 * Loads a copy of the synthetic greet task whose `fixture.json` has more fields.
 *
 * @param parent - The folder the copy goes in.
 * @param fields - The fields.
 * @param exec - Runs git.
 * @returns The fixture.
 */
export async function greetWith(
  parent: string,
  fields: object,
  exec: Exec = spawnExec,
): Promise<Fixture> {
  const dir = join(parent, 'synthetic-greet')
  await cp(join(TASKS, 'synthetic-greet'), dir, { recursive: true })
  const json: unknown = JSON.parse(await readFile(join(dir, 'fixture.json'), 'utf8'))
  await writeFile(join(dir, 'fixture.json'), JSON.stringify(Object.assign({}, json, fields)))
  return loadFixture(dir, exec)
}

/**
 * A machine that can't seal, for tests about anything else.
 *
 * @returns Its refusal.
 */
export const noSeal: Seal = () => Promise.resolve({ refusal: 'a test needs none' })

/**
 * A machine with nothing to do, for tests about anything else.
 *
 * @returns Its state.
 */
export const idleHost = (): HostState => ({ name: 'test-machine', cores: 4, load: [0, 0, 0] })

/** A diff that does the synthetic greet task, as a run would record it. */
export const GREET_FIX = `diff --git a/greet.sh b/greet.sh
--- a/greet.sh
+++ b/greet.sh
@@ -1,3 +1,3 @@
 #!/bin/sh
 # Prints a greeting.
-echo "Hello, world!"
+echo "Hello, \${1:-world}!"
`

/** A fixture shipping a stub `gh` in `bin/` and a check that runs a script from `checks/`. */
export const STUB_GH = join(import.meta.dirname, 'tasks', 'stub-gh')

/** What the stub `gh` prints. */
export const STUB_GH_OUTPUT = 'evals-stub-gh'
