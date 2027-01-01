# agent-tools

My agent-first tools: CLIs that coding agents run across many projects, in one Bun workspace. Each prints a structured result with a short text summary. The skills that teach agents to use them live in [benfeather/skills](https://github.com/benfeather/skills).

## Tools

| Package                                           | Command       | Does                                                                                                  |
| ------------------------------------------------- | ------------- | ----------------------------------------------------------------------------------------------------- |
| [`@benfeather/godot-cli`](packages/godot-cli)     | `godot-cli`   | Runs a Godot 4 project's workflows: setup, checks, tests, scenarios, captures, the editor and its MCP |
| [`@benfeather/blender-cli`](packages/blender-cli) | `blender-cli` | Runs headless Blender under the machine's engine controls                                             |
| [`@benfeather/skill-evals`](packages/evals)       | `skill-evals` | Runs a task fixture under a condition in a headless agent, and grades the runs                        |
| [`@benfeather/skill-lint`](packages/skill-lint)   | `skill-lint`  | Checks a repo's skills against the agentskills.io spec and the house rules                            |

They run on Bun 1.4 or later, on Linux and macOS.

## Install

Add a tool to a project as a devDependency and run it from there:

```sh
bun add -d @benfeather/godot-cli
bunx --no-install @benfeather/godot-cli --help
```

Keep the scope: npm's plain `godot-cli` and `blender-cli` are unrelated packages, which bunx fetches when the project's install is missing, or runs from its cache even with `--no-install`.

## Layout

| Path                       | Holds                                               |
| -------------------------- | --------------------------------------------------- |
| `packages/godot-cli/`      | godot-cli, on engine-runtime                        |
| `packages/blender-cli/`    | blender-cli, on engine-runtime                      |
| `packages/evals/`          | skill-evals, the eval harness                       |
| `packages/skill-lint/`     | skill-lint                                          |
| `packages/engine-runtime/` | The engine controls godot-cli and blender-cli share |
| `packages/vitest-setup/`   | The test setup the packages share                   |

engine-runtime and vitest-setup are private: the published tools bundle what they use of them.

## Development

```sh
nix develop       # every program the gate and the engine tests run
bun install
bun run check     # the gate
bun run fmt:fix   # format in place
```

`bun run check` runs `bun run checks`, then the tests, and stops at the first failure. The checks, in order:

1. `fmt`: oxfmt, in check mode.
2. `lint`: oxlint.
3. `typecheck`: tsc in every workspace package.
4. `shellcheck`: shellcheck on skill-evals' `doctor.sh`.
5. `python`: ruff and basedpyright on blender-cli's Python, through `packages/blender-cli/scripts/check-python.sh`. A missing tool fails it with the command that installs it.
6. `gdscript`: gdformat and gdlint on godot-cli's GDScript, through `packages/godot-cli/scripts/check-gdscript.sh`. A missing tool fails it with the command that gives it.
7. `fallow`: dead code, complexity, duplication, and the import boundaries: engine-runtime imports none of this repo's packages, and blender-cli and godot-cli only engine-runtime's entry.
8. `release`: `scripts/release_test.sh`, which runs the release scripts against throwaway repositories.
9. `hooks`: `scripts/pre_commit_test.sh`, which runs the pre-commit hook in one.
10. `affected`: `scripts/affected_packages_test.sh`, which runs the selection of packages to test in one.
11. `tarball`: `scripts/pack-release.sh`, which packs every public package and runs its tarball test on the tarball it packed.

`bun run test` is Vitest in each package the changes since `origin/master` can affect, which `scripts/affected-packages.sh` prints: all of them on `master` itself, or after a change outside `packages/` other than to the docs. Arguments after it reach each package's Vitest, so CI runs half of every suite with `--shard=1/2`.

[docs/agents/landing.md](docs/agents/landing.md) covers CI, the selftests on real engines, and how a change lands.

### Releasing

`scripts/release.sh <version>`, on an up-to-date and clean `master`, adds the commits since the previous tag to `CHANGELOG.md`, commits that, tags it `v<version>` and pushes both. The tag starts [`.github/workflows/release.yml`](.github/workflows/release.yml), which packs every package not marked `private` at that version, runs each one's tarball test, and publishes them to npm through trusted publishing, with provenance and no token. A version can be released once: a second run for it fails. Pull requests that change the release path, and manual runs of the workflow, dry-run the publish.

npm binds each package's trusted publisher to this repository and to `release.yml`'s name, so a renamed repository or workflow needs its publisher set again before it can release. A new package has to be on npm before its publisher can be set, so publish its first version by hand, then trust this repository:

```sh
scripts/pack-release.sh 0.0.1 .tmp/first
npm publish ./.tmp/first/benfeather-<name>-0.0.1.tgz --access public
npm trust github @benfeather/<name> --repo benfeather/agent-tools --file release.yml --allow-publish
```

## License

MIT ([LICENSE](LICENSE)).
