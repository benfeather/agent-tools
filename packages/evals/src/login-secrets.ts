import type { z } from 'zod'

import { EvalsError } from './evals-error.ts'

/**
 * The fields of a Codex or Grok login that open nothing, and that a run's output could hold by
 * chance, as a commit holds its author's email. Any other field may be a secret.
 */
const PUBLIC_FIELDS: ReadonlySet<string> = new Set([
  'account_id',
  'api_origin',
  'auth_mode',
  'chatgpt_user_id',
  'client_id',
  'create_time',
  'email',
  'expires_at',
  'issuer',
  'last_refresh',
  'oidc_issuer',
  'plan_type',
  'user_id',
])

/**
 * Parses a login file, without quoting it when it can't be read, as a parser's own error would.
 *
 * @param harness - The name of the harness whose login it is.
 * @param text - What the file holds.
 * @param schema - What it must be.
 * @returns The login.
 * @throws EvalsError `no-credential` when it isn't one.
 */
export function parseLogin<T>(harness: string, text: string, schema: z.ZodType<T>): T {
  try {
    return schema.parse(JSON.parse(text))
  } catch {
    throw new EvalsError('no-credential', `${harness}’s login file isn’t the JSON its login writes`)
  }
}

/**
 * Lists the strings in a login that may be secret, however deep.
 *
 * @param login - The login, or a value in it.
 * @returns Them.
 */
export function secretsIn(login: unknown): string[] {
  if (typeof login === 'string') return [login]
  if (typeof login !== 'object' || login === null) return []
  return Object.entries(login)
    .filter(([field]) => !PUBLIC_FIELDS.has(field))
    .flatMap(([, value]) => secretsIn(value))
}
