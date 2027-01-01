import { inspect } from 'node:util'

import { EvalsError } from './evals-error.ts'

/**
 * Tells whether a text holds one of a session's credentials. It is a function so that the values
 * stay in memory: nothing that prints or serialises one shows them.
 */
export type HoldsSecret = (text: string) => boolean

/** The shortest value taken for a secret, since a shorter one could be an ordinary word. */
const MIN_SECRET_CHARS = 12

/**
 * Lists how a harness can write a value down: as it is, inside JSON, and as its bytes' numbers,
 * which is how Grok repeats what a command printed.
 *
 * @param value - The value.
 * @returns Each form.
 */
function formsOf(value: string): string[] {
  return [value, JSON.stringify(value).slice(1, -1), Buffer.from(value).join(',')]
}

/**
 * Makes the test for a session's credentials. One that the agent encoded in some other way, or
 * printed in part, isn't found.
 *
 * @param values - The credentials' values.
 * @returns The test.
 */
export function secretTest(values: readonly string[]): HoldsSecret {
  const forms = values
    .filter((value) => value.length >= MIN_SECRET_CHARS)
    .flatMap((value) => formsOf(value))
  return (text) => forms.some((form) => text.includes(form))
}

/**
 * Takes an error out of reach when it holds a credential, as one that quotes a CLI's output can.
 *
 * @param error - What was thrown.
 * @param holdsSecret - The test for the session's credentials.
 * @returns The error, or one in its place that says only that it was withheld.
 */
export function withoutSecret(error: unknown, holdsSecret: HoldsSecret): unknown {
  const shown = inspect(error, { depth: null, maxStringLength: null, maxArrayLength: null })
  if (!holdsSecret(shown)) return error
  return new EvalsError(
    'secret-found',
    'the run failed with an error that held its credential, so the error is withheld',
  )
}
