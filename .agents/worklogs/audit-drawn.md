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
