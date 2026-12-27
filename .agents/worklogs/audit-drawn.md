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
| small-window                                                                                      | 6 → 5                                                               | plain x11 shot and views (same gd/small_window.gd); the movie also proves the project's own size and the strip        |
| movie-size                                                                                        | 6 → 3                                                               | rows of a branch another row takes; no `--resolution` moved to small-window                                           |
| capture-engine                                                                                    | 4 → 3                                                               | the sound floor is a segment of the walk past the hole; views run once, and now prove the hook ran                    |
| scene-engine                                                                                      | 5 → 4                                                               | movie (small-window); rig now reads a real skeleton, trace runs once                                                  |
| shot-setup                                                                                        | 9 → 6                                                               | missing file, unreadable shots: loud, same branch                                                                     |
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
| editor                                                                                                      | 6 → 5            | no Xvfb (engine/display has it); now checks that a human's editor has a window                                                                         |
| editor-display                                                                                              | 1 → 1            | one spoiled log, not two                                                                                                                               |
| editor-gpu                                                                                                  | 8 → 7            | an editor that prints no header                                                                                                                        |
| editor-restart                                                                                              | 3 → 2            | 9 s of waiting that editor-waits proves without a wait. The other wait (about 10 s) stays: it is skills#100, and needs a grace longer than the timeout |
| editor-refresh                                                                                              | 6 → 5            | the hung dev shell, now in mcp/serve in process                                                                                                        |
| settings-form                                                                                               | 16 → 14          | a line that sets nothing, no project.godot                                                                                                             |
| ports-edges                                                                                                 | 3 → 2            | every set taken: loud                                                                                                                                  |
| mac-editor                                                                                                  | 6 → 5            | opens on the desktop: asserted in editor and editor-restart                                                                                            |
| asset-rescan, editor-claims, editor-edges, editor-waits, first-scan, import-cache, managed-processes, ports | kept             |                                                                                                                                                        |

No test any more: `editor start` with all 100 port sets taken.

Done: scene, placement, image, bench, assets, import, editor. Next: extensions, then builds, mcp, mcp-extension. Tried and failed: nothing.

## extensions (101 tests, 176.7 s → 83 tests, about 54 s)

| File in merge/                                                                      | Before → after   | What went, and why                                                                                                                                          |
| ----------------------------------------------------------------------------------- | ---------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| merge-gut-pass                                                                      | 5 → 3            | two `.env` tests of 9 merges are one of 5; the target that moves follows the rerun                                                                          |
| merge-dirty                                                                         | 9 → 4            | four states of one worktree share a repo; after the gate, the same `uncommittedFiles` judges, so one run shows it; the GUT step's stray is merge-gut-pass's |
| merge-gut                                                                           | 5 → 4            | a give-up on the machine: merge-child holds it                                                                                                              |
| merge-scenarios                                                                     | 21 → 18          | `--sweeps` and a branch holding its target through a whole merge (the choice is tested alone); a `**` glob                                                  |
| merge-text                                                                          | 3 → 0, file gone | wording                                                                                                                                                     |
| merge-judge                                                                         | 2 → 1            | the first line of a message                                                                                                                                 |
| merge-conflicts                                                                     | 7 → 6            | outside git                                                                                                                                                 |
| merge-inputs                                                                        | 10 → 8           | two more paths no commit holds                                                                                                                              |
| evidence-copy, merge, merge-child, merge-evidence, merge-preflight, merge-subfolder | kept             |                                                                                                                                                             |

## builds (19 → 17), mcp (50 → 43), mcp-extension (50 → 47)

37.6 s → 20.4 s.

| File                                                                     | Before → after | What went, and why                                                                                  |
| ------------------------------------------------------------------------ | -------------- | --------------------------------------------------------------------------------------------------- |
| builds/worktrees                                                         | 10 → 8         | three parses of a preset file are one                                                               |
| builds/portability, scratch-cache                                        | kept           |                                                                                                     |
| mcp/bridge-cut                                                           | 8 → 5          | ways to end that take one branch                                                                    |
| mcp/refusals                                                             | 3 → 2          | the same refusal, read twice                                                                        |
| mcp/check-calls                                                          | 2 → 1          | wording                                                                                             |
| mcp/addon                                                                | 12 → 10        | default URL, no version in plugin.cfg                                                               |
| mcp/serve                                                                | 10 → 10        | the pinned server's path went; the hung dev shell came from editor, and the LSP port is now checked |
| mcp/catalog, mcp, node-clear-route, node-set-route, resource-write-route | kept           |                                                                                                     |
| mcp-extension/require-editor-extension                                   | 13 → 11        | two edited copies judged by the same rule                                                           |
| mcp-extension/install-mcp-extension-bundle                               | 11 → 10        | an older copy, which install-mcp-extension upgrades with CRLF too                                   |
| mcp-extension, the other ten files                                       | kept           |                                                                                                     |

Done: every folder. Next: the unused helpers and seams, the gate, a fair timing of the base. Tried and failed: nothing.

## Final numbers

Old and new tests run back to back on the same machine, 3 workers, both green: 607 tests, 543.0 summed seconds → 501 tests, 362.2 s. (The seconds in the headings above compare runs under different load; use these.)

| File                                        | Tests   | Seconds     |
| ------------------------------------------- | ------- | ----------- |
| assets/move                                 | 2 → 2   | 1.0 → 0.7   |
| bench/bench-engine                          | 2 → 2   | 8.2 → 6.7   |
| bench/bench-file                            | 4 → 4   | 0.0 → 0.0   |
| bench/compare                               | 12 → 12 | 0.2 → 0.2   |
| bench/measure                               | 6 → 6   | 0.0 → 0.0   |
| bench/report-text                           | 4 → 3   | 0.0 → 0.0   |
| bench/targets                               | 7 → 6   | 0.0 → 0.0   |
| builds/portability                          | 5 → 5   | 0.2 → 0.2   |
| builds/scratch-cache                        | 4 → 4   | 2.6 → 3.3   |
| builds/worktrees                            | 10 → 8  | 18.0 → 11.6 |
| editor/asset-rescan                         | 1 → 1   | 2.1 → 2.6   |
| editor/editor-claims                        | 1 → 1   | 2.1 → 2.1   |
| editor/editor-display                       | 1 → 1   | 5.4 → 2.8   |
| editor/editor-edges                         | 4 → 4   | 4.3 → 4.9   |
| editor/editor-gpu                           | 8 → 7   | 19.3 → 11.7 |
| editor/editor-refresh                       | 6 → 5   | 7.7 → 5.1   |
| editor/editor-restart                       | 3 → 2   | 23.4 → 13.9 |
| editor/editor-waits                         | 4 → 4   | 0.4 → 0.8   |
| editor/editor                               | 6 → 5   | 16.4 → 11.7 |
| editor/first-scan                           | 4 → 4   | 0.6 → 0.8   |
| editor/import-cache                         | 5 → 5   | 12.4 → 9.9  |
| editor/lsp-port                             | 1 → 0   | 0.2 → 0.0   |
| editor/mac-editor                           | 6 → 5   | 13.9 → 8.1  |
| editor/managed-processes                    | 2 → 2   | 0.3 → 0.3   |
| editor/ports-edges                          | 3 → 2   | 0.3 → 0.3   |
| editor/ports                                | 1 → 1   | 3.3 → 2.2   |
| editor/processes                            | 12 → 4  | 1.7 → 0.7   |
| editor/settings-form                        | 16 → 14 | 1.8 → 1.7   |
| extensions/merge/evidence-copy              | 7 → 7   | 1.3 → 1.3   |
| extensions/merge/merge-child                | 13 → 13 | 1.0 → 1.8   |
| extensions/merge/merge-conflicts            | 7 → 6   | 9.8 → 6.9   |
| extensions/merge/merge-dirty                | 9 → 4   | 10.3 → 4.6  |
| extensions/merge/merge-evidence             | 6 → 6   | 11.6 → 7.8  |
| extensions/merge/merge-gut-pass             | 5 → 3   | 44.3 → 27.4 |
| extensions/merge/merge-gut                  | 5 → 4   | 13.9 → 9.8  |
| extensions/merge/merge-inputs               | 10 → 8  | 2.2 → 1.8   |
| extensions/merge/merge-judge                | 2 → 1   | 0.0 → 0.0   |
| extensions/merge/merge-preflight            | 3 → 3   | 2.2 → 2.6   |
| extensions/merge/merge-scenarios            | 21 → 18 | 24.6 → 18.5 |
| extensions/merge/merge-subfolder            | 1 → 1   | 0.3 → 0.4   |
| extensions/merge/merge-text                 | 3 → 0   | 0.0 → 0.0   |
| extensions/merge/merge                      | 9 → 9   | 17.7 → 15.6 |
| image/crop                                  | 3 → 3   | 1.5 → 1.8   |
| image/measure                               | 9 → 8   | 1.5 → 0.0   |
| image/numbers                               | 4 → 4   | 1.5 → 1.5   |
| image/paths                                 | 5 → 2   | 0.8 → 0.7   |
| image/sheet-cli                             | 2 → 2   | 1.6 → 1.9   |
| image/sheet-font                            | 2 → 1   | 0.5 → 0.1   |
| import/bring-back                           | 1 → 1   | 1.2 → 0.9   |
| import/drift-text                           | 2 → 0   | 0.0 → 0.0   |
| import/helper-classes                       | 2 → 1   | 4.4 → 3.4   |
| import/import-commit                        | 6 → 3   | 5.6 → 2.2   |
| import/import-edges                         | 5 → 2   | 0.4 → 0.3   |
| import/import-output                        | 3 → 4   | 0.3 → 0.6   |
| import/import-recording                     | 1 → 1   | 0.2 → 0.2   |
| import/log                                  | 10 → 10 | 0.0 → 0.0   |
| import/post-import-drift                    | 3 → 2   | 1.6 → 1.3   |
| import/post-import-editor                   | 2 → 2   | 1.2 → 1.2   |
| import/post-import-engine                   | 2 → 1   | 42.2 → 24.4 |
| import/post-import-scripts                  | 3 → 2   | 2.7 → 1.5   |
| import/progress                             | 4 → 4   | 0.5 → 0.7   |
| import/run                                  | 6 → 5   | 4.5 → 4.2   |
| import/stale-edges                          | 3 → 3   | 0.4 → 0.5   |
| import/state                                | 16 → 16 | 3.0 → 2.9   |
| import/stopped-attempt                      | 2 → 2   | 6.1 → 5.7   |
| mcp-extension/bundle-version                | 1 → 1   | 0.0 → 0.0   |
| mcp-extension/gdscript                      | 3 → 3   | 2.8 → 2.3   |
| mcp-extension/global-names                  | 2 → 2   | 4.8 → 4.1   |
| mcp-extension/install-mcp-extension-bundle  | 11 → 10 | 0.1 → 0.1   |
| mcp-extension/install-mcp-extension-partial | 1 → 1   | 0.0 → 0.0   |
| mcp-extension/install-mcp-extension-removal | 3 → 3   | 0.1 → 0.0   |
| mcp-extension/install-mcp-extension         | 6 → 6   | 0.1 → 0.1   |
| mcp-extension/order                         | 2 → 2   | 0.0 → 0.0   |
| mcp-extension/protocol-matches              | 3 → 3   | 0.0 → 0.0   |
| mcp-extension/require-editor-extension      | 13 → 11 | 0.3 → 0.4   |
| mcp-extension/restore-install               | 4 → 4   | 0.3 → 0.6   |
| mcp-extension/source                        | 1 → 1   | 0.0 → 0.0   |
| mcp/addon                                   | 12 → 10 | 3.4 → 3.5   |
| mcp/bridge-cut                              | 8 → 5   | 5.1 → 2.4   |
| mcp/catalog                                 | 2 → 2   | 0.8 → 1.0   |
| mcp/check-calls                             | 2 → 1   | 0.0 → 0.0   |
| mcp/mcp                                     | 4 → 4   | 1.1 → 0.6   |
| mcp/node-clear-route                        | 2 → 2   | 0.0 → 0.0   |
| mcp/node-set-route                          | 3 → 3   | 0.0 → 0.0   |
| mcp/refusals                                | 3 → 2   | 0.3 → 0.4   |
| mcp/resource-write-route                    | 4 → 4   | 0.0 → 0.0   |
| mcp/serve                                   | 10 → 10 | 1.2 → 1.3   |
| placement/audit-engine                      | 7 → 7   | 11.7 → 7.1  |
| placement/report                            | 8 → 7   | 0.0 → 0.0   |
| scene/capture-engine                        | 4 → 3   | 28.8 → 18.3 |
| scene/capture-inputs                        | 3 → 3   | 1.0 → 0.7   |
| scene/clip-samples-engine                   | 4 → 4   | 1.3 → 0.7   |
| scene/clips-engine                          | 6 → 2   | 4.8 → 1.2   |
| scene/clips                                 | 7 → 7   | 0.0 → 0.0   |
| scene/movie-size                            | 6 → 3   | 23.6 → 9.8  |
| scene/movie                                 | 7 → 6   | 0.7 → 0.7   |
| scene/queued-engine-lease                   | 8 → 5   | 7.1 → 3.7   |
| scene/queued-lease                          | 2 → 1   | 2.4 → 0.9   |
| scene/rig                                   | 12 → 5  | 0.0 → 0.0   |
| scene/scene-engine                          | 5 → 4   | 12.7 → 4.3  |
| scene/scene                                 | 8 → 5   | 0.0 → 0.0   |
| scene/settle-drift                          | 1 → 1   | 8.0 → 5.9   |
| scene/shot-camera                           | 1 → 1   | 1.9 → 0.8   |
| scene/shot-memory-limit                     | 3 → 3   | 0.0 → 0.0   |
| scene/shot-setup                            | 9 → 6   | 3.2 → 2.3   |
| scene/small-window                          | 6 → 5   | 18.6 → 9.3  |
| scene/stage-gpu                             | 2 → 0   | 1.0 → 0.0   |
| scene/stage-stops                           | 1 → 1   | 0.8 → 0.6   |
| scene/stage                                 | 5 → 4   | 0.0 → 0.0   |
| scene/trace                                 | 9 → 6   | 0.0 → 0.0   |
| scene/views-file                            | 5 → 4   | 0.0 → 0.0   |
| scene/walk-blocks                           | 3 → 2   | 0.0 → 0.0   |
| scene/walk-detect                           | 15 → 15 | 1.2 → 0.6   |
| scene/walk-frames                           | 3 → 2   | 0.0 → 0.0   |
| scene/walk-moving-engine                    | 3 → 3   | 26.1 → 20.5 |
| scene/walk-path                             | 9 → 9   | 0.0 → 0.0   |
| scene/walk-pictures                         | 2 → 1   | 1.0 → 0.3   |
| scene/walk-report                           | 6 → 5   | 0.1 → 0.1   |

Red checks: broke one source line at a time (the view hook's keys, the clip diff, the pass key's environment, the LSP port, staged edits in `uncommittedFiles`, a headless desktop editor, the empty `dest_files`, the audit's seed). The merged test that should notice went red each time; the source is restored.

For the orchestrator, in `src/` (not mine to change): `attemptFailure` and `ImportStop` (import/attempt.ts), `serverEntry` (mcp/serve.ts) and `runsText` (scene/walk-run.ts) are exported for no one now: `fallow dead-code` names them, `fallow audit --gate all` passes. `releaseBase` (mcp/addon.ts), `nodeDepth` and `describeConnection` (scene/scene.ts) are used in their own files alone. In tests/support, nothing sets `FAKE_TEST_RESULT` any more.

Done: all of it. Next: nothing. Tried and failed: nothing.
