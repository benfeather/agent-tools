#!/usr/bin/env bash
# Prints the folder of each package whose tests this checkout's changes can affect, one a line:
# those changed since `git merge-base HEAD origin/master`, committed or not, and those that depend
# on them through a `workspace:` entry. Prints every package when it can't tell: a changed path it
# doesn't know, no merge base, or no change at all (master itself). scripts/test.sh and CI use it.
#
#   scripts/affected-packages.sh
set -euo pipefail

cd "$(dirname "$0")/.."

everything() {
  echo "affected-packages: all of them: $1" >&2
  for manifest in packages/*/package.json; do echo "${manifest%/package.json}"; done
  exit 0
}

base=$(git merge-base HEAD origin/master 2>/dev/null) ||
  everything 'HEAD has no merge base with origin/master'
# A rename counts as both its paths, since the package a file left is affected too
changed=$(git diff --name-only --no-renames "$base" && git ls-files --others --exclude-standard)
[[ -n $changed ]] || everything 'nothing differs from origin/master'

# No test's result depends on these. godot-cli reads its README, only to hash its own sources.
docs='^([^/]+\.md|LICENSE|docs/.*|packages/[^/]+/README\.md)$'
affected=()
while IFS= read -r path; do
  [[ $path =~ $docs ]] && continue
  [[ $path =~ ^(packages/[^/]+)/ && -f ${BASH_REMATCH[1]}/package.json ]] ||
    everything "$path can affect any package"
  affected+=("${BASH_REMATCH[1]}")
done <<<"$changed"

# shellcheck disable=SC2016 # jq's variables, not the shell's
jq -rn '
  [inputs | {
    folder: (input_filename | rtrimstr("/package.json")),
    name,
    needs: [.dependencies, .devDependencies, .peerDependencies, .optionalDependencies
      | values | to_entries[] | select(.value | startswith("workspace:")) | .key]
  }] as $packages
  | def with_dependents:
      . as $folders
      | [$packages[] | select(.folder | IN($folders[])) | .name] as $names
      | [$packages[] | select((.folder | IN($folders[])) or any(.needs[]; IN($names[]))) | .folder];
  $ARGS.positional | until(with_dependents == .; with_dependents)[]
' packages/*/package.json --args ${affected[@]+"${affected[@]}"}
