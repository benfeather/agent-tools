#!/usr/bin/env bash
# Runs every package's tests, one package after another, since each suite fills the machine's cores.
# Arguments reach each package's Vitest (`bun run --filter` would drop them). A failing package
# doesn't stop the rest, and the last line names each one that failed.
#
#   scripts/test.sh [vitest options]
set -euo pipefail

cd "$(dirname "$0")/.."

failed=()
for package in packages/*/; do
  echo "== $package"
  # A package with fewer test files than shards has none to run in some of them
  (cd "$package" && bun run test --passWithNoTests "$@") || failed+=("$package")
done
if ((${#failed[@]})); then
  echo "test: failed in ${failed[*]}" >&2
  exit 1
fi
