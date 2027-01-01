#!/usr/bin/env bash
# affected_packages_test.sh: affected-packages.sh in a throwaway repository. A package it leaves out
# goes untested until the change is on master. The gate runs it as `bun run affected`.
#
#   bash scripts/affected_packages_test.sh
set -euo pipefail

here=$(cd "$(dirname "$0")" && pwd)
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
export GIT_CONFIG_GLOBAL=/dev/null GIT_CONFIG_NOSYSTEM=1
export GIT_AUTHOR_NAME=t GIT_AUTHOR_EMAIL=t@t GIT_COMMITTER_NAME=t GIT_COMMITTER_EMAIL=t@t
failures=0
repo=$tmp/repo
all='game runtime setup solo studio'

# The package $1, depending on the workspace packages after it.
package() {
  mkdir -p "$repo/packages/$1/src"
  echo 1 >"$repo/packages/$1/src/index.ts"
  jq -n '{name: "@scope/\($ARGS.positional[0])", dependencies: {zod: "catalog:"},
    devDependencies: ($ARGS.positional[1:] | map({"@scope/\(.)": "workspace:*"}) | add)}' \
    --args "$@" >"$repo/packages/$1/package.json"
}
# Starts a branch off master for the case $1.
branch() {
  case=$1
  git -C "$repo" switch -q --discard-changes -C topic master
}
# Writes the files $@, each with the case as its content, and commits them.
change() {
  for file in "$@"; do
    mkdir -p "$(dirname "$repo/$file")"
    echo "$case" >"$repo/$file"
  done
  git -C "$repo" add -A
  git -C "$repo" commit -qm "$case"
}
# Fails unless the packages selected are exactly $1.
selects() {
  local out
  out=$("$repo/scripts/affected-packages.sh" 2>"$tmp/err" | sed 's,^packages/,,' | paste -sd ' ' -) ||
    out="a failure: $(<"$tmp/err")"
  [[ $out == "$1" ]] && return
  echo "FAIL ($case): selected '$out', not '$1'" >&2
  failures=$((failures + 1))
}

git init -q -b master "$repo"
mkdir "$repo/scripts"
cp "$here/affected-packages.sh" "$repo/scripts/"
package setup
package runtime setup
package game runtime setup
package studio runtime
package solo setup
case='setup'
change README.md flake.nix
git -C "$repo" update-ref refs/remotes/origin/master master

branch 'master itself'
selects "$all"

branch 'one package'
change packages/solo/src/index.ts
selects 'solo'

branch 'a dependency of several'
change packages/runtime/src/index.ts
selects 'game runtime studio'

branch 'a dependency of a dependency' # studio needs setup through runtime alone
change packages/setup/src/index.ts
selects "$all"

branch 'docs'
change README.md docs/agents/landing.md packages/game/README.md
selects ''

branch 'docs beside a package'
change README.md packages/solo/src/index.ts
selects 'solo'

branch 'a root file'
change flake.nix packages/solo/src/index.ts
selects "$all"

branch 'an unknown path'
change packages/solo/src/index.ts packages/stray.ts
selects "$all"

branch 'a file moved between packages'
git -C "$repo" mv packages/game/src/index.ts packages/solo/src/moved.ts
git -C "$repo" commit -qm "$case"
selects 'game solo'

branch 'uncommitted changes'
echo changed >"$repo/packages/game/src/index.ts"
echo new >"$repo/packages/solo/src/untracked.ts"
selects 'game solo'
rm "$repo/packages/solo/src/untracked.ts"

branch 'no merge base'
change packages/solo/src/index.ts
git clone -q --depth 1 --branch topic "file://$repo" "$tmp/shallow"
git -C "$tmp/shallow" fetch -q --depth 1 origin master:refs/remotes/origin/master
repo=$tmp/shallow selects "$all"

if ((failures > 0)); then
  echo "affected_packages_test: $failures failed" >&2
  exit 1
fi
echo 'affected_packages_test: all passed'
