import { z } from 'zod'

import type { UnrenewableLogin } from '../harness.ts'
import { parseLogin, secretsIn } from '../login-secrets.ts'

/** Grok's `auth.json`: one login per account server. */
const LOGINS = z.record(z.string(), z.record(z.string(), z.unknown()))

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
  const logins = parseLogin('grok', text, LOGINS)
  const kept = Object.entries(logins).map(([server, login]) => [
    server,
    Object.fromEntries(Object.entries(login).filter(([field]) => field !== 'refresh_token')),
  ])
  return { text: JSON.stringify(Object.fromEntries(kept)), secrets: secretsIn(logins) }
}
