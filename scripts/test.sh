#!/usr/bin/env bash
# Runs the tests of the packages affected-packages.sh selects, one package after another, since each
# suite fills the cores it is given: half the machine's on Linux, so other agents can work, all of
# them in CI.
# Arguments reach each package's Vitest (`bun run --filter` would drop them). A failing package
# doesn't stop the rest, and the last line names each one that failed.
#
#   scripts/test.sh [vitest options]
set -euo pipefail

cd "$(dirname "$0")/.."

affected=$(scripts/affected-packages.sh)
if [[ -z $affected ]]; then
  echo "test: the changes affect no package's tests"
  exit 0
fi

# Every process the tests start inherits this, engines too; fewer Vitest workers wouldn't cap those,
# which run threads of their own. A run someone already confined keeps its cores.
cores=$(nproc 2>/dev/null || echo 1)
if [[ -z ${CI:-} ]] && ((cores > 1 && cores == $(nproc --all))) && command -v taskset >/dev/null; then
  taskset -cp "0-$((cores / 2 - 1))" $$ >/dev/null
fi

failed=()
for package in $affected; do
  echo "== $package"
  # A package with fewer test files than shards has none to run in some of them
  (cd "$package" && bun run test --passWithNoTests "$@") || failed+=("$package")
done
if ((${#failed[@]})); then
  echo "test: failed in ${failed[*]}" >&2
  exit 1
fi
