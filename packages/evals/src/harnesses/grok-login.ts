import { z } from 'zod'

import { EvalsError } from '../evals-error.ts'
import type { UnrenewableLogin } from '../harness.ts'
import { parseLogin, secretsIn } from '../login-secrets.ts'

/** Grok's `auth.json`: one login per account server. */
const LOGINS = z.record(z.string(), z.record(z.string(), z.unknown()))

/**
 * Turns a Grok login into `GROK_AUTH`, which signs Grok in with no file, less its refresh token. Grok
 * asks for a renewal only with that field (`scripts/probe-grok-login.sh`), so it can't renew the
 * login it came from, and says it isn't signed in once the access token expires. The access token is
 * good for up to 60 days, and a file would show it to the agent: Grok reads `auth.json` throughout a
 * run, so it can't be taken away once read. Grok keeps the variable from commands, and
 * `proc_protection` (`grok.ts`) and the seal close the ways to it through `/proc`. The other fields
 * stay, since one holds the account's choice on data retention.
 *
 * @param text - What `auth.json` holds.
 * @returns The variable, and the secrets in the file.
 * @throws EvalsError `no-credential` when the file can't be read as one login.
 */
export function withoutRefreshToken(text: string): UnrenewableLogin {
  const logins = parseLogin('grok', text, LOGINS)
  const [login, ...others] = Object.values(logins)
  if (login === undefined || others.length > 0) {
    const held = Object.keys(logins).length
    throw new EvalsError(
      'no-credential',
      `grok’s login file holds ${held} logins, and a run takes one: set XAI_API_KEY`,
    )
  }
  const { refresh_token: _renews, ...kept } = login
  return { env: { GROK_AUTH: JSON.stringify(kept) }, secrets: secretsIn(logins) }
}
