# audit-packages

Branch `test/audit-package-tests`, base 4d8cb6d5. The tests of every package but godot-cli.

## Checkpoint

Done: all four packages judged, trimmed, passing and committed. Next: nothing; the orchestrator lands it.

## Totals

Test seconds are the sum of each test's time in one run, on a machine shared with two other workers, so they are indicative.

| Package        | Tests     | Lines          | Test s       |
| -------------- | --------- | -------------- | ------------ |
| skill-lint     | 132 → 78  | 1,429 → 1,251  | 0.4 → 0.1    |
| blender-cli    | 221 → 133 | 3,351 → 2,640  | 35.1 → 11.9  |
| engine-runtime | 403 → 322 | 7,519 → 6,488  | 45.4 → 10.5  |
| evals          | 672 → 560 | 10,280 → 9,831 | 131.3 → 28.2 |

## skill-lint

| File (`tests/`)           | Before | After | What went and why                                           |
| ------------------------- | ------ | ----- | ----------------------------------------------------------- |
| `exec`                    | 1      | 0     | missing program fails loudly                                |
| `house-rules`             | 27     | 11    | fixture-completeness meta-test; rows the unslop tests cover |
| `parse-frontmatter`       | 7      | 5     | no-file row; boolean row                                    |
| `parse-glossary`          | 3      | 1     | merged into one                                             |
| `parse-options`           | 4      | 2     | kept unknown flag and stray argument                        |
| `parse-ratchet`           | 5      | 2     | kept bad JSON and unknown rule                              |
| `rules/frontmatter-rules` | 9      | 3     | rows on the same branch                                     |
| `rules/prose`             | 8      | 7     | ratchet integration, covered by apply-ratchet               |
| `rules/term-rules`        | 4      | 3     | a tool list's items                                         |
| `rules/top-level-entries` | 3      | 2     | file named after the folder                                 |
| `rules/unslop-fixtures`   | 30     | 15    | meta-test over the fixtures                                 |
| `strip-harness-fields`    | 4      | 3     | no-frontmatter case                                         |
| `validate-spec`           | 6      | 3     | mock's call log; valid skill; folder without SKILL.md       |

Same number of tests: apply-ratchet, format-report, lint-skills, load-skill, rules/relative-links, rules/unslop-catalog.

## blender-cli

| File (`tests/`)   | Before | After | What went and why                                         |
| ----------------- | ------ | ----- | --------------------------------------------------------- |
| `args`            | 12     | 5     | refusals moved into no-engine                             |
| `blender`         | 7      | 5     | no version, not found: loud                               |
| `checkout`        | 3      | 1     | default argument; ~/.cache fallback                       |
| `checks`          | 19     | 16    | wide row, missing argument, script run directly           |
| `cli`             | 11     | 5     | help text; gui stop; in-process repeat of a parse failure |
| `doctor-install`  | 6      | 4     | Xvfb found; two merged                                    |
| `doctor`          | 5      | 2     | exited record, null pid, unset limits                     |
| `gui-command`     | 2      | 0     | command line as a call log                                |
| `gui-display`     | 3      | 1     | kept the hang                                             |
| `gui-failures`    | 8      | 6     | merged; deadline stepped                                  |
| `gui-no-scopes`   | 2      | 0     | platform stand-in                                         |
| `gui-owned-paths` | 2      | 0     | renamed gui-owned-race, one duplicate dropped             |
| `gui-owned-race`  | 0      | 1     | from gui-owned-paths                                      |
| `gui-scopes`      | 6      | 3     | duplicate stop paths                                      |
| `gui-start`       | 3      | 0     | one moved to gui-joined, rest duplicates                  |
| `gui-wake`        | 2      | 1     | duplicate                                                 |
| `gui-worker`      | 8      | 5     | duplicates of the CLI path                                |
| `gui`             | 6      | 5     | wording                                                   |
| `jobs`            | 11     | 5     | duplicates of engine-runtime job tests                    |
| `limits`          | 6      | 4     | default against its literal                               |
| `mcp`             | 7      | 5     | tool list and wording                                     |
| `no-engine`       | 51     | 29    | same-branch rows; one watched Blender for all             |
| `output`          | 9      | 3     | exact wording                                             |
| `run-memory`      | 3      | 2     | duplicate                                                 |
| `run-report`      | 4      | 3     | wording                                                   |
| `run`             | 8      | 5     | duplicates of run-report                                  |

Same number of tests: gui-joined, gui-live, gui-owned, gui-real-scope, hook-parent, peaks, run-gpu, run-request.

## engine-runtime

| File (`tests/`)      | Before | After | What went and why                                                                                  |
| -------------------- | ------ | ----- | -------------------------------------------------------------------------------------------------- |
| `admission-checks`   | 5      | 2     | GPU lease size, no cap in a turn, admit never gave: covered by gpu-pool and memory-admission       |
| `admission-failures` | 6      | 5     | process inside a covering admission                                                                |
| `admission-lease`    | 5      | 4     | keeps its lease throughout: heartbeat tests cover it                                               |
| `admission-refusals` | 7      | 0     | codes covered by shared-pool, admission, memory-admission, memory-floor                            |
| `admission`          | 16     | 13    | root caller naming a live admission, 1e300 budget, floor-wait figure                               |
| `admitted-run`       | 9      | 8     | runs to its end under a cap it fits                                                                |
| `beat-stamp`         | 3      | 1     | kernel's boot id read back                                                                         |
| `cancellation`       | 3      | 2     | 300 ms real wait                                                                                   |
| `foreign-holder`     | 3      | 2     | watched no more (bookkeeping)                                                                      |
| `git-place`          | 6      | 4     | root is its own; git listing nothing                                                               |
| `gpu-card`           | 6      | 5     | default probe                                                                                      |
| `gpu-driver`         | 2      | 1     | no driver; wording loosened                                                                        |
| `gpu-pool`           | 11     | 9     | duplicate sizing rows                                                                              |
| `gpu-use`            | 3      | 2     | platform arm                                                                                       |
| `job-cancel`         | 6      | 5     | older cancelled records                                                                            |
| `job-children`       | 5      | 4     | Windows stand-in                                                                                   |
| `job-lifecycle`      | 8      | 6     | adoption fields; second provenance variant                                                         |
| `job-store`          | 5      | 4     | wait gives it once: job-wait-claim covers it                                                       |
| `job-worker`         | 7      | 5     | announce; no worker                                                                                |
| `libc-clock`         | 2      | 1     | mocked platform                                                                                    |
| `lock-dir`           | 17     | 13    | bookkeeping; rare errno branches                                                                   |
| `lock-heartbeat`     | 9      | 8     | throwing notice                                                                                    |
| `mac-processes`      | 6      | 2     | no-libSystem and off-Mac stand-ins                                                                 |
| `machine-config`     | 16     | 10    | path defaults; same-branch rows                                                                    |
| `machines`           | 3      | 0     | tested the fake                                                                                    |
| `memory-admission`   | 16     | 14    | non-finite budget, missing amount; queue order now read from the queue, not a 600 ms sleep         |
| `memory-available`   | 3      | 1     | vm_stat stand-ins                                                                                  |
| `memory-budget`      | 5      | 4     | 0 usable bytes                                                                                     |
| `memory-floor`       | 5      | 4     | look cadence                                                                                       |
| `memory-room`        | 3      | 1     | floor of 0; clock                                                                                  |
| `memory-watch`       | 5      | 4     | peak: memory.test covers it; exact cadence loosened                                                |
| `pid-namespace`      | 1      | 0     | reads one link                                                                                     |
| `pool-place`         | 4      | 2     | defaults                                                                                           |
| `process-identity`   | 8      | 6     | plain stat line; X merged with zombie                                                              |
| `run-stop`           | 10     | 8     | moving deadline, clean stop, stacks taken, immediate fail pattern: other stop tests cover the path |
| `slept-ms`           | 2      | 1     | off-Linux stand-in                                                                                 |
| `slot-wait`          | 10     | 9     | short deadline                                                                                     |
| `small-readers`      | 5      | 3     | negative wait, no records, log paths                                                               |
| `stale-heartbeat`    | 4      | 3     | bookkeeping                                                                                        |
| `stepped-clock`      | 1      | 0     | tested the fake                                                                                    |
| `tool-error`         | 5      | 2     | types and wording                                                                                  |
| `vm-stat`            | 7      | 5     | off-Mac; empty row                                                                                 |
| `workspace-files`    | 5      | 4     | privatePath                                                                                        |

Same number of tests: admission-boundary, atomic-text, await-end, job-cancel-owner, job-poll, job-settle-race, job-wait-claim, lasting-holders, log-follow, log-tail, memory-claim, memory-scope, memory, next-look-broken, next-look, observable, owner-gone, pool-records, pool-remove, process-signal, protocol, read-record, recovery-guard, run-output, run-result, shared-pool, slept-ms-clocks, stale-on-sight, started-holder, wait-description, waits-unwatched, waits-wake, wrapper-ended.

## evals

| File (`tests/`)     | Before | After | What went and why                                    |
| ------------------- | ------ | ----- | ---------------------------------------------------- |
| `activation-log`    | 32     | 31    | empty log                                            |
| `asked-check`       | 12     | 9     | same-branch noes                                     |
| `asked-record`      | 4      | 3     | takes over from a command check                      |
| `build-condition`   | 24     | 22    | missing pinned commit; withCondition's skills folder |
| `build-sandbox`     | 16     | 15    | entrypoint name                                      |
| `check-once`        | 7      | 6     | unreadable row                                       |
| `cli-options`       | 34     | 25    | same-branch rows                                     |
| `codex-skills`      | 5      | 4     | non-zero exit                                        |
| `cohort-size`       | 12     | 6     | rows                                                 |
| `conditions-config` | 2      | 1     | no config: loud                                      |
| `doctor`            | 27     | 7     | seven machines in place of 27 starts                 |
| `false-keeps`       | 13     | 7     | rows                                                 |
| `forecast`          | 8      | 5     | rows                                                 |
| `format-pool`       | 5      | 3     | dashes; pooled counts                                |
| `format-rechecks`   | 4      | 2     | wording                                              |
| `format-scorecard`  | 9      | 7     | rows and wording                                     |
| `grade-fixture`     | 13     | 12    | no runs; wording checked in process                  |
| `grade-pair`        | 7      | 6     | row                                                  |
| `grade-pool`        | 7      | 5     | rows                                                 |
| `grader-for`        | 9      | 6     | rows                                                 |
| `grader-input`      | 17     | 16    | rubric wording                                       |
| `harness-command`   | 6      | 4     | tier names                                           |
| `judge`             | 15     | 14    | hang: grade-resume covers it                         |
| `judgement-log`     | 5      | 4     | effort merged                                        |
| `load-fixture`      | 18     | 14    | rows                                                 |
| `one-order`         | 8      | 7     | wording                                              |
| `pilot-command`     | 17     | 9     | rows                                                 |
| `pilot`             | 10     | 9     | writes its result: pilot-command covers it           |
| `recheck-counts`    | 3      | 2     | hidden rubric                                        |
| `recheck`           | 9      | 8     | pools merged with scorecards                         |
| `round-robin`       | 12     | 6     | rows                                                 |
| `run-agent`         | 5      | 4     | skill not held                                       |
| `run-costs`         | 5      | 4     | cost in the verdict                                  |
| `run-fixture`       | 24     | 18    | load and no-trigger cases merged into the shared run |
| `settle-files`      | 8      | 4     | constants; no probe; no init event                   |
| `usage`             | 2      | 0     | help text                                            |
| `why`               | 8      | 7     | six lines, wording                                   |
| `worktree`          | 3      | 2     | no remote                                            |
| `write-agent-shell` | 2      | 1     | no PATH                                              |

Same number of tests: activation-rate, agent-shell, check-files, checks-read-run, claude-builtins, commit-ids, compare-counts, count-behaviours, counted-runs, counts-registration, failed-runs, fisher-test, fixture-tools, grade-resume, grader-sees-run, keep-verdicts, load-condition, make-pilot-runs, parse-transcript, permutation-test, pilot-checks, pilot-runs, pilot-sizes, pool-counts, pool, registration, repo-skills-listing, reworded-input, run-account, run-checks, run-fixture-repo-skills, run-folder-names, run-variance, seal, sealed-run, skill-reach, summarise, tie-verdict, trigger-runs.

In those: blender-cli's `gui-joined`, `peaks`, `run-gpu` and `run-request` were merged or stepped, engine-runtime's `run-result` steps its log waits, `shared-pool`, `memory`, `wait-description`, `job-cancel-owner` and `recovery-guard` lost an assertion on wording or a rethrow, and evals' `registration` shares one registered copy.

## Behaviour with no test now

- blender-cli: `gui` with no `XDG_CACHE_HOME`; `gui` where files can't be watched; `gui stop` where the machine has no systemd scopes; GUI_NOT_STARTED; a reset connection's error kind.
- engine-runtime: a lock's rare errno branches; the pid namespace's and boot id's fallbacks when their `/proc` file is missing; the off-platform refusals.
- evals: `doctor.sh`'s single-tool variants; a judge that never answers, other than through `grade-resume`.
- Wording of help, notes and reports, everywhere.

## Not run here

The Linux-only tests skip on this Mac: engine-runtime 4, evals 8, blender-cli 2. They need a run on Linux.

## Left for the source's owner

- `bootIdAt` and `namespaceAt` (engine-runtime) are exported and take a path only for deleted tests: each has one caller, in its own file.
- `darwinAvailableBytes(command)` (engine-runtime): only its default is used. `checkout(cwd = process.cwd())` (blender-cli): every caller passes `cwd`, so the default is unused.
- Unused support helpers: none left. Bugs found in `src/`: none.
