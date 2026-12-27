# audit-drawn

Worktree `/Users/ben/.t3/worktrees/agent-tools/t3-3ecd596d-ce608b5edee570e3`, branch `test/audit-drawn-tests`.

Done: read every owned test; baseline 607 tests, 775.0 summed test seconds. Next: edit folder by folder, scene first. Tried and failed: nothing yet.

Baseline (files, tests, seconds): scene 29/155/210.5, placement 2/15/54.6, image 6/25/18.2, bench 6/35/9.1, assets 1/2/1.1, import 17/71/78.3, editor 18/84/188.9, extensions 14/101/176.7, builds 3/19/10.6, mcp 10/50/15.1, mcp-extension 12/50/11.9.

## scene (155 tests, 210.5 s → 116 tests, 62.4 s)

| File                                                                                              | Before → after                                                      | What went, and why                                                                                                    |
| ------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| stage-gpu                                                                                         | 2 → 0, file gone                                                    | queued-lease draws under the real lease; core/engine-admission and engine-runtime/admitted-run hold GPU_NOT_INHERITED |
| queued-lease                                                                                      | 2 → 1                                                               | the engine-slot row, which queued-engine-lease has                                                                    |
| queued-engine-lease                                                                               | 8 → 5                                                               | engine memory for one command, not three: the same wait                                                               |
| clips-engine                                                                                      | 6 → 2                                                               | five starts merged into one; the self-comparison now compares two clips that differ, and checks by how much           |
| clip-samples-engine                                                                               | 4 → 4                                                               | one start fewer                                                                                                       |
| small-window                                                                                      | 7 → 5                                                               | plain x11 shot and views (same gd/small_window.gd); the movie also proves the project's own size and the strip        |
| movie-size                                                                                        | 6 → 3                                                               | rows of a branch another row takes; no `--resolution` moved to small-window                                           |
| capture-engine                                                                                    | 4 → 3                                                               | the sound floor is a segment of the walk past the hole; views run once, and now prove the hook ran                    |
| scene-engine                                                                                      | 5 → 4                                                               | movie (small-window); rig now reads a real skeleton, trace runs once                                                  |
| shot-setup                                                                                        | 8 → 6                                                               | missing file, unreadable shots: loud, same branch                                                                     |
| rig, scene, trace, movie, stage, views-file, walk-blocks, walk-frames, walk-pictures, walk-report | wording and formatting of text output, and identities no bug breaks |                                                                                                                       |

No test any more: `clips` "unavailable" foot height, `movie` under stretch aspect `expand`, wording of rig, clips and trace text.
Seen, not fixed: `scene clips --diff` gives two identical rotation tracks a difference of up to 0.056 degrees (rounding in `angle_to`).

Done: scene. Next: placement, image, bench, assets. Tried and failed: nothing.

## placement, image, bench, assets (77 tests, 83.0 s → 69 tests, 14.2 s)

The baseline ran on a busier machine, so part of each fall in seconds is load, not the edit.

| File                                                                                          | Before → after  | What went, and why                                                                                       |
| --------------------------------------------------------------------------------------------- | --------------- | -------------------------------------------------------------------------------------------------------- |
| placement/audit-engine                                                                        | 7 → 7           | the third audit (another seed): the scene now names a crate for the seed it was given                    |
| placement/report                                                                              | 8 → 7           | how a long list is cut                                                                                   |
| image/measure                                                                                 | 9 → 8           | the real-file diff and crop, which numbers and crop have; the heatmap file is now checked in numbers     |
| image/paths                                                                                   | 5 → 2           | three reads share one worktree; `user://` on two stand-in platforms (engine/visuals, scenario/user-data) |
| image/sheet-font                                                                              | 2 → 1           | no font found: loud                                                                                      |
| bench/report-text                                                                             | 4 → 3           | formatting of a median                                                                                   |
| bench/targets                                                                                 | a duplicate row |                                                                                                          |
| bench/bench-engine, bench-file, compare, measure; assets/move; image/crop, numbers, sheet-cli | kept            |                                                                                                          |

Done: scene, placement, image, bench, assets. Next: import. Tried and failed: nothing.

## import (71 tests, 78.3 s → 59 tests, 25.2 s)

| File                                                                                                        | Before → after   | What went, and why                                                                                                          |
| ----------------------------------------------------------------------------------------------------------- | ---------------- | --------------------------------------------------------------------------------------------------------------------------- |
| drift-text                                                                                                  | 2 → 0, file gone | how names are listed in a message                                                                                           |
| import-edges                                                                                                | 5 → 2            | outside git, no worktree: rare branches that do nothing; the wording of a stopped attempt (stopped-attempt proves the stop) |
| helper-classes                                                                                              | 2 → 1            | a static scan for `.gdignore`; the real import proves it                                                                    |
| post-import-engine                                                                                          | 2 → 1            | one chain of four imports, not six                                                                                          |
| post-import-drift                                                                                           | 3 → 2            | doctor's readiness, which the real-engine test reads                                                                        |
| post-import-scripts                                                                                         | 3 → 2            | the changed list, which the plan's test holds                                                                               |
| import-commit                                                                                               | 6 → 3            | null and throwing scripts (real engine); the empty `dest_files` is now a unit test of import-output                         |
| import-output                                                                                               | 3 → 4            | gained the empty `dest_files`                                                                                               |
| run                                                                                                         | 6 → 5            | the same log as the missing-textures test                                                                                   |
| bring-back, import-recording (#341), log, post-import-editor, progress, stale-edges, state, stopped-attempt | kept             |                                                                                                                             |

No test any more: an import in a checkout outside git; whether a stopped attempt's message says it hung or ran out of time.

Done: scene, placement, image, bench, assets, import. Next: editor. Tried and failed: nothing.

## editor (84 tests, 188.9 s → 67 tests, about 45 s)

| File                                                                                                        | Before → after   | What went, and why                                                                                                                                     |
| ----------------------------------------------------------------------------------------------------------- | ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| processes                                                                                                   | 12 → 4           | engine-runtime's run-stop, run-result and core/locks hold them; kept the reused pid, the cancelled wait, the grandchild and the last line of a log     |
| lsp-port                                                                                                    | 1 → 0, file gone | editor.test reads each worktree's port through its server                                                                                              |
| editor                                                                                                      | 7 → 6            | no Xvfb (engine/display has it); now checks that a human's editor has a window                                                                         |
| editor-display                                                                                              | 1 → 1            | one spoiled log, not two                                                                                                                               |
| editor-gpu                                                                                                  | 8 → 7            | an editor that prints no header                                                                                                                        |
| editor-restart                                                                                              | 3 → 2            | 9 s of waiting that editor-waits proves without a wait. The other wait (about 10 s) stays: it is skills#100, and needs a grace longer than the timeout |
| editor-refresh                                                                                              | 6 → 5            | the hung dev shell, now in mcp/serve in process                                                                                                        |
| settings-form                                                                                               | 13 → 11          | a line that sets nothing, no project.godot                                                                                                             |
| ports-edges                                                                                                 | 3 → 2            | every set taken: loud                                                                                                                                  |
| mac-editor                                                                                                  | 6 → 5            | opens on the desktop: asserted in editor and editor-restart                                                                                            |
| asset-rescan, editor-claims, editor-edges, editor-waits, first-scan, import-cache, managed-processes, ports | kept             |                                                                                                                                                        |

No test any more: `editor start` with all 100 port sets taken.

Done: scene, placement, image, bench, assets, import, editor. Next: extensions, then builds, mcp, mcp-extension. Tried and failed: nothing.

## extensions (101 tests, 176.7 s → 83 tests, about 54 s)

| File in merge/                                                                      | Before → after   | What went, and why                                                                                                                                          |
| ----------------------------------------------------------------------------------- | ---------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| merge-gut-pass                                                                      | 5 → 3            | two `.env` tests of 9 merges are one of 5; the target that moves follows the rerun                                                                          |
| merge-dirty                                                                         | 10 → 4           | four states of one worktree share a repo; after the gate, the same `uncommittedFiles` judges, so one run shows it; the GUT step's stray is merge-gut-pass's |
| merge-gut                                                                           | 5 → 4            | a give-up on the machine: merge-child holds it                                                                                                              |
| merge-scenarios                                                                     | 23 → 20          | `--sweeps` and a branch holding its target through a whole merge (the choice is tested alone); a `**` glob                                                  |
| merge-text                                                                          | 3 → 0, file gone | wording                                                                                                                                                     |
| merge-judge                                                                         | 2 → 1            | the first line of a message                                                                                                                                 |
| merge-conflicts                                                                     | 7 → 6            | outside git                                                                                                                                                 |
| merge-inputs                                                                        | 10 → 8           | two more paths no commit holds                                                                                                                              |
| evidence-copy, merge, merge-child, merge-evidence, merge-preflight, merge-subfolder | kept             |                                                                                                                                                             |

## builds (19 → 17), mcp (50 → 43), mcp-extension (50 → 47)

37.6 s → 20.4 s.

| File                                                                     | Before → after | What went, and why                                                                                  |
| ------------------------------------------------------------------------ | -------------- | --------------------------------------------------------------------------------------------------- |
| builds/worktrees                                                         | 11 → 9         | three parses of a preset file are one                                                               |
| builds/portability, scratch-cache                                        | kept           |                                                                                                     |
| mcp/bridge-cut                                                           | 8 → 5          | ways to end that take one branch                                                                    |
| mcp/refusals                                                             | 3 → 2          | the same refusal, read twice                                                                        |
| mcp/check-calls                                                          | 2 → 1          | wording                                                                                             |
| mcp/addon                                                                | 11 → 9         | default URL, no version in plugin.cfg                                                               |
| mcp/serve                                                                | 10 → 10        | the pinned server's path went; the hung dev shell came from editor, and the LSP port is now checked |
| mcp/catalog, mcp, node-clear-route, node-set-route, resource-write-route | kept           |                                                                                                     |
| mcp-extension/require-editor-extension                                   | 13 → 11        | two edited copies judged by the same rule                                                           |
| mcp-extension/install-mcp-extension-bundle                               | 11 → 10        | an older copy, which install-mcp-extension upgrades with CRLF too                                   |
| mcp-extension, the other ten files                                       | kept           |                                                                                                     |

Done: every folder. Next: the unused helpers and seams, the gate, a fair timing of the base. Tried and failed: nothing.
