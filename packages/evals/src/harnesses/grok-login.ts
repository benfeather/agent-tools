import { z } from 'zod'

/** Grok's `auth.json`: one login per account server. */
const LOGINS = z.record(z.string(), z.record(z.string(), z.unknown()))

/**
 * Takes the refresh token out of a Grok login. Grok asks for a renewal only with that field
 * (`scripts/probe-grok-login.sh`), so a CLI on the result can't renew the login it came from, and
 * says it isn't signed in once the access token expires. The rest stays, since it holds the
 * account's choice on data retention.
 *
 * @param text - What `auth.json` holds.
 * @returns The same logins, for a sandbox's `auth.json`.
 */
export function withoutRefreshToken(text: string): string {
  const logins = Object.entries(LOGINS.parse(JSON.parse(text)))
  return JSON.stringify(
    Object.fromEntries(
      logins.map(([server, login]) => [
        server,
        Object.fromEntries(Object.entries(login).filter(([field]) => field !== 'refresh_token')),
      ]),
    ),
  )
}
