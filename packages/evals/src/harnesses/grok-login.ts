import { z } from 'zod'

import { EvalsError } from '../evals-error.ts'
import type { UnrenewableLogin } from '../harness.ts'

/** Grok's `auth.json`: one login per account server. */
const LOGINS = z.record(z.string(), z.record(z.string(), z.unknown()))

/** The fields anyone may know, which a run's output could hold by chance. Any other may be a secret. */
const PUBLIC_FIELDS: ReadonlySet<string> = new Set([
  'auth_mode',
  'create_time',
  'expires_at',
  'oidc_issuer',
  'api_origin',
  'user_id',
])

/**
 * Lists the strings in a value, however deep.
 *
 * @param value - The value.
 * @returns Them.
 */
function stringsIn(value: unknown): string[] {
  if (typeof value === 'string') return [value]
  if (typeof value !== 'object' || value === null) return []
  return Object.values(value).flatMap((each) => stringsIn(each))
}

/**
 * Parses a login, without quoting it when it can't be read, as a parser's own error would.
 *
 * @param text - What `auth.json` holds.
 * @returns Its logins.
 * @throws EvalsError `no-credential` when it isn't one.
 */
function parseLogins(text: string): z.infer<typeof LOGINS> {
  try {
    return LOGINS.parse(JSON.parse(text))
  } catch {
    throw new EvalsError('no-credential', 'grok’s auth.json isn’t the JSON its login writes')
  }
}

/**
 * Takes the refresh token's field out of a Grok login. Grok asks for a renewal only with that field
 * (`scripts/probe-grok-login.sh`), so a CLI on the result can't renew the login it came from, and
 * says it isn't signed in once the access token expires. That is all it does: the access token
 * stays, good for up to 60 days and able to be the refresh token's very value, so the agent can read
 * a working credential. The rest stays too, since it holds the account's choice on data retention.
 *
 * @param text - What `auth.json` holds.
 * @returns The same logins, for a sandbox's `auth.json`, and the secrets in them.
 * @throws EvalsError `no-credential` when the file can't be read as a login.
 */
export function withoutRefreshToken(text: string): UnrenewableLogin {
  const logins = Object.entries(parseLogins(text))
  const kept = logins.map(([server, login]) => [
    server,
    Object.fromEntries(Object.entries(login).filter(([field]) => field !== 'refresh_token')),
  ])
  const secrets = logins
    .flatMap(([, login]) => Object.entries(login))
    .filter(([field]) => !PUBLIC_FIELDS.has(field))
    .flatMap(([, value]) => stringsIn(value))
  return { text: JSON.stringify(Object.fromEntries(kept)), secrets }
}
