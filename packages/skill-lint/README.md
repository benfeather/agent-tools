# skill-lint

Checks every skill in a repo against the [agentskills.io](https://agentskills.io) spec, through the official `skills-ref validate`, and against Ben Feather's house rules. It names each violation with its file, its rule and its fix.

## Use

It runs on Bun 1.4 or later, on Linux and macOS, and needs [uv](https://docs.astral.sh/uv/) on PATH to run `skills-ref`.

```sh
bun add -d @benfeather/skill-lint
bunx --no-install skill-lint
```

Run it from the repo's root. It checks each folder in `skills/`; `--skills <dir>` names another. It exits 0 when clean, 1 on a violation, and 2 when it could not run.

- **`--spec-only`** checks the spec alone, for a repo that doesn't follow the house rules.
- **The ratchet**, `skill-lint-ratchet.json` or `--ratchet <file>`, lists known violations by skill, then rule, then subject. A finding not listed fails, and so does a listed one that no longer occurs: delete an entry when you fix its violation. `--write-ratchet` records the current findings as the allowlist; use it only for a baseline, and review its diff.

## What it checks

- **Spec**: `skills-ref`, pinned in `src/validate-spec.ts`. `src/harness-fields.ts` names the frontmatter fields a harness reads beyond the spec (Claude Code's `disable-model-invocation`, for one), each with the harness that reads it. skill-lint strips them before `skills-ref validate`; any other unknown field still fails.
- **Descriptions**: a budget, and a trigger that says when to load the skill. A skill with `disable-model-invocation: true` needs no trigger, since only the user invokes it.
- **Layout**: the name matches the folder, the top-level entries are the spec's, relative links resolve, and `SKILL.md` keeps to its size budget. `src/budgets.ts` holds both budgets and how they were set.
- **Names**: no harness or model is named, so a skill works in any of them.
- **Prose**: `src/rules/prose.ts` holds `SKILL.md` and the Markdown directly in `references/` to the mechanical rules of the [unslop catalog](https://github.com/benfeather/skills/blob/master/skills/writing-for-humans/references/unslop.md), reporting each as `unslop-<number>` with the fix. It skips code, link targets, URLs, straight-quoted mentions, frontmatter other than `description`, and `references/unslop.md` itself. Nested references, such as vendored text under its own `NOTICE`, are out of scope. A term the `GLOSSARY.md` beside the skills folder defines is exempt, plurals included, so defining a term there turns its entries stale. A skill that carries the catalog tags each enforced rule `[lint]`, and `unslop-catalog` flags a tag that is missing or wrong.

## Changing a rule

`src/rules/unslop-checks.ts` lists the prose patterns. After a release that adds or drops one, benfeather/skills changes the catalog's `[lint]` tags in the commit that takes the new version.

`tests/fixtures/<rule>/` holds a skill that breaks that rule; `tests/fixtures/clean/` breaks none. A new rule needs its fixture, or the suite fails. From this folder, `bun src/cli.ts --skills tests/fixtures/<rule>` shows the rule firing.
