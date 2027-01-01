#!/usr/bin/env bash
# Shows whether the installed Grok Build tries to renew an expired login, with a refresh token and
# without one. A run gets a login without one, in GROK_AUTH as here, so a run can't renew, and so rotate, the real login.
# The login is made up, and there is no network: a stand-in on localhost answers for the account
# server. Exits 0 when Grok asked for a renewal with the token and never without it.
# Usage, in `nix develop` on Linux: scripts/probe-grok-login.sh
set -euo pipefail

root=$(mktemp -d)
trap 'rm -rf "$root"' EXIT
host=api2.cursor.sh

nix shell nixpkgs#openssl -c openssl req -x509 -newkey rsa:2048 -nodes -days 2 -subj "/CN=$host" \
  -addext "subjectAltName=DNS:$host" -addext basicConstraints=critical,CA:FALSE \
  -keyout "$root/key.pem" -out "$root/cert.pem" 2>/dev/null
echo "127.0.0.1 localhost $host" >"$root/hosts"

cat >"$root/server.ts" <<'TS'
Bun.serve({
  hostname: '127.0.0.1',
  port: 443,
  tls: { key: Bun.file(`${import.meta.dir}/key.pem`), cert: Bun.file(`${import.meta.dir}/cert.pem`) },
  fetch(request) {
    console.log(request.method, new URL(request.url).pathname)
    return Response.json({ error: 'unauthorized' }, { status: 401 })
  },
})
TS

cat >"$root/login.ts" <<'TS'
const encoded = (part: object) => Buffer.from(JSON.stringify(part)).toString('base64url')
const exp = Math.floor(Date.now() / 1000) - 3600
const claims = { sub: 'probe', exp, iss: 'https://cursor.com', type: 'session' }
const key = [encoded({ alg: 'HS256', typ: 'JWT' }), encoded(claims), 'c2ln'].join('.')
const login = {
  key,
  auth_mode: 'oidc',
  create_time: new Date().toISOString(),
  user_id: 'probe',
  expires_at: new Date(exp * 1000).toISOString(),
  oidc_issuer: 'https://cursor.com',
  api_origin: 'https://api2.cursor.sh',
  ...(process.argv[2] === 'with' ? { refresh_token: key } : {}),
}
console.log(JSON.stringify(login))
TS

# Prints the requests Grok made on an expired login <with|without> a refresh token
requests() {
  # shellcheck disable=SC2016 # the sandbox's shell expands it
  bwrap --ro-bind / / --dev /dev --proc /proc --tmpfs /tmp --tmpfs /home --ro-bind "$root" /tmp/probe \
    --ro-bind "$root/hosts" "$(realpath /etc/hosts)" --unshare-user --uid 0 --gid 0 \
    --cap-add CAP_NET_BIND_SERVICE --unshare-net --unshare-pid --die-with-parent --clearenv \
    --setenv PATH "$(dirname "$(realpath "$(command -v grok)")"):$PATH" \
    --setenv SSL_CERT_FILE /tmp/probe/cert.pem --setenv NIX_SSL_CERT_FILE /tmp/probe/cert.pem \
    --setenv HOME /tmp/home --setenv GROK_HOME /tmp/home/.grok \
    bash -c '
      mkdir -p "$GROK_HOME"
      GROK_AUTH=$(bun /tmp/probe/login.ts "$1")
      export GROK_AUTH
      bun /tmp/probe/server.ts >/tmp/requests &
      sleep 1
      echo hi | timeout 8 "$2" -p >/dev/null 2>&1 || true
      cat /tmp/requests
    ' probe "$1" "$(realpath "$(command -v grok)")"
}

grok --version
requests with >"$root/with" &
requests without >"$root/without" &
wait
renewals() { grep -c '/oauth/token' "$root/$1" || true; }
echo "renewals asked for: $(renewals with) with a refresh token, $(renewals without) without"
[[ $(renewals with) -gt 0 && $(renewals without) -eq 0 ]]
