import { inspect } from 'node:util'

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
 * White space, as it is or escaped inside JSON, however deep. An escape is only looked for from its
 * first backslash, or a long run of them would take the square of its length.
 */
const SPACE = /\s+|(?<!\\)\\+[nrt]/gu

/**
 * Makes the test for a session's credentials, which finds one split by white space too. One that the
 * agent encoded in some other way, split by anything else or printed in part isn't found.
 *
 * @param values - The credentials' values.
 * @returns The test.
 */
export function secretTest(values: readonly string[]): HoldsSecret {
  const forms = values
    .filter((value) => value.length >= MIN_SECRET_CHARS)
    .flatMap((value) => formsOf(value))
  const joined = forms.map((form) => form.replaceAll(SPACE, ''))
  return (text) => {
    if (forms.length === 0) return false
    if (forms.some((form) => text.includes(form))) return true
    const unspaced = text.replaceAll(SPACE, '')
    return joined.some((form) => unspaced.includes(form))
  }
}

/**
 * Tells whether an error holds a credential, as one that quotes a CLI's output can.
 *
 * @param error - What was thrown.
 * @param holdsSecret - The test for the session's credentials.
 * @returns True when its message, its causes or its fields do.
 */
export function errorHolds(error: unknown, holdsSecret: HoldsSecret): boolean {
  return holdsSecret(inspect(error, { depth: null, maxStringLength: null, maxArrayLength: null }))
}
