# audit-core

Worktree: /Users/ben/.t3/worktrees/agent-tools/t3-bd2b9a6f-60d9f0447b4155fe, branch chore/audit-core-tests, base 4d8cb6d5.
Tools (gitignored): packages/godot-cli/.tmp/cut.ts FILE TITLE... deletes a test block by a piece of its title; .tmp/dig.sh OUT FILES... joins tests without JSDoc and imports; .tmp/base.json baseline timings.

## Decisions, to apply (D = delete test, F = delete file; the rest is kept)

- top: cli D "keeps its own working directory", "something other than an error", "hook without a kind"; outside rows down to [], scene, scene shot --help, --schema; open-stdin rows down to 2. no-engine: loops, not a test per command. registry D "one order".
- core F: descriptions, commit-guard-refusals (staged/merge-dirty tests hold it), entry-point, error-message, narrow, on-path, render-values, forwarded-refusals (after checking scenario/forwarded-flags covers it).
- core D: arguments "every positional word", "refused by name before"; argument-shapes "empty run of words"; claim-lost "names it in minutes"; command "group prints its usage", "no command prints", "operation's flags describe", "positional's usage names", "neither description nor type"; desktop-display "looks for the session's sockets"; editors "ended gives no display"; engine-version "not found"; engine-claims "admits under the memory floor"; environment "refuses a Bun older", "refused off Linux", "macOS runs the command in its sandbox"; history-file "appending no lines"; operation-contracts "runs in the dev shell", "rejects unknown flags", 2 nested help, "--schema", "without shell escaping"; operation-names "old name sweep", "any other passes through"; locks "child handed its parent's lease"; pinned-sources "holding a tab"; readable-path "outside the checkout says"; render "step's note follows"; slot-pool "defaults to half"; slots "doctor reports the GPU lease"; usage width test, and one loop in place of a test per command; admission-refusals row "copies claiming more"; memory-claims "4-copy headless".
- core speed: slot-waits steps the clock, not 6 s; foreground-slot-wait one row; locks no-limit waiter waits on the queue, not 200 ms.
- engine F: sway-server, sweep-text.
- engine D: display-edges "cannot start", "NVIDIA driver whose library matches"; display "headless run gets its environment", "driver override that names no file", "wayland without sway"; engine-project describeStale; gpu-lease "pool of its own"; mac-embedded "only a run drawn on macOS"; memory "doctor reports", "without a limit a command goes", "caps a scope's"; oversize-claim "leaves a run already headless"; pinned-project EACCES, "warns of it on stderr"; run-display "headless by default" (plan test holds it); run-edges but check-only; run-grep "returns the lines it matches"; run-lease network; run-output "says when a grep", "nothing of its own"; runtime-folder "no mount table", "with what the compositor left"; version "names its exit code", 4.8.1 row, 4.8 row; visuals "refused image path names", tile args, montage.
- jobs F: cancel-unverified. D: evidence-artifacts "read as a file", "no ids pins"; job-evidence "first ten", "before per-file digests", "without a tally"; retention "loose file"; start "does not exist", SIGINT row; view "names a failed job's error code", "--logs --full"; wait "failed" row. tally/view: drop key-order asserts.
- workers D: mcp "needs a request"; wait-for-discovery "blocks hold no".
- setup D: doctor-install it.each(used), "names none", "every binary present"; doctor-report first; guard "more pointers"; hooks "git pull after cd", "git log is not", "merge and editor refresh pass", "hook operation runs", "carries no command"; runtime-probes to 1 row; seed-cache "can't read the sibling's"; setup-extension "names the extension-only"; setup three "hooks install" (hooks-install holds them). hooks-install in process, not a CLI each.
- output F: refusals. verdict D: "first 10 failures", "long point is cut", "no point fails", "no bound".
- selftest F: fixture. D: checks Mac; selftest --help, fixtureNote, GUT from flag/env/refuse; tally "every problem", "error rather than", "cuts a long", "leads the text", "same verdict".
- format D: check-in-parts rows lint {} and format {7}, "empty or gone"; sized-format "preview fails", "whole batch". format.test: drop description asserts.
- change F: refusals. D: change-git "git gave none"; change-set "beside itself", "says why and how"; mark "equal marks"; reach "an empty change set", "first five", row tests/fixtures/rules. Relax message regexes to codes.
- checks D: bare-load "loads the named scripts and passes"; checks "Markdown links resolve", "code spans, fenced"; links-parity "broken inline link", "link out of the checkout"; scripts limit 101 row. texture-imports: compare path and user, not the fix's words.
- game-tests D: budget "GUT runs the test function it last started" kept; gut-runs "configured tests.command gets the names" kept, "leak at exit" kept, #213 (with #291 one run each: keep #291); gut-shards "none of whose shards can launch"; junit case without a name; reached-tests kept; scratch F (gut-runs, gut-shards hold it); script-functions "read once"; select kept; shard-failures "keeps no details", trims; stacks gdb order trimmed, "Linux only"; test-cases kept, relaxed; test-function "--test is a flag", "replay names it"; test-functions F but the empty refusal; test-limit relation, not numbers.
- verify F: steps-text. D: assert-contained "broken package link"; busy "no details of its own"; copy-packages happy path and the platform rows; pass-edges "no tree, so no pass key", "with no index yet", "past 500", "with no PATH"; source "engine steps play no", override rows to one; staged-helpers "says nothing", "no Error passes"; staged-tree-shapes "links alone", "HEAD names no blob"; staged-tree "index git can't read" (staged-cache holds it). steps: no 150 ms sleep. Relax exact lines in gate-reuse and steps.
- scenario (1): affected-deleted relax note. affected D "counted together", "a change beside a loaded file"; "a deleted script every run reached" loses its page half. budget D "told to split", relax. contracts: drop the name order. copies: exact command to contains; merge the copyCommand tests; shorter client sleep. copy-endings: cancel waits on the log, not 300 ms. descriptions: all but the schema file.
- scenario (2): forwarded-flags F (after a grep); gpu first test keeps its render half; limits-and-list F; mac-copies trimmed; play-times drops costText and 4000; recipes D "missed late marker", "one line", "where a shots recipe's". Relax pacing.
  Baseline is done: .tmp/base.json.
- scenario (3) F: report-edges (report holds its failures). D: refusal-edges "--alone over one"; run-selection "a manifest edit's selection line"; run-shapes "random seed"; scenarios "headless run of a scenario that exists" (the --no-shots test holds it); report "names how it drew"; video-tools "ffprobe cannot read". shot-stems: distinct names. Relax report, refusals.
  Baseline: 1761 tests, 9 skipped, none failing, 647.4 s summed (top 247/18.4, core 423/77.0, engine 144/77.4, jobs 72/50.9, workers 24/2.6, setup 134/65.6, output 24/6.4, verdict 14/0.6, selftest 68/4.1, format 34/13.3, scenario 205/127.8, verify 124/84.9, change 101/35.4, checks 52/38.9, game-tests 95/44.2).
  Every file is judged. Next: apply the cuts, by folder.

Done: cuts applied, passing and committed for top, core, engine, jobs, workers, setup, output, verdict, selftest, format. Next: scenario, verify, change, checks, game-tests; then the table, the checks and the report.

Done: every folder cut, passing and committed; fmt, lint and typecheck pass. Next: nothing.

## Result

1761 tests to 1118, 9 skipped before and after. Seconds are summed test times, each side from a run at 3 workers. Before and after, by folder, tests / lines / seconds:

| Folder     | Before             | After             |
| ---------- | ------------------ | ----------------- |
| top        | 247 / 534 / 18.4   | 29 / 509 / 13.9   |
| core       | 423 / 5187 / 77.0  | 193 / 4469 / 47.3 |
| engine     | 144 / 3128 / 77.4  | 117 / 2781 / 46.6 |
| jobs       | 72 / 2035 / 50.9   | 60 / 1883 / 28.0  |
| workers    | 24 / 403 / 2.6     | 22 / 383 / 3.5    |
| setup      | 134 / 1679 / 65.6  | 104 / 1488 / 36.6 |
| output     | 24 / 395 / 6.4     | 15 / 322 / 3.4    |
| verdict    | 14 / 205 / 0.6     | 10 / 166 / 0.3    |
| selftest   | 68 / 568 / 4.1     | 53 / 457 / 3.0    |
| format     | 34 / 600 / 13.3    | 30 / 578 / 10.1   |
| scenario   | 205 / 5036 / 127.8 | 174 / 4514 / 77.9 |
| verify     | 124 / 2302 / 84.9  | 104 / 2169 / 61.9 |
| change     | 101 / 1539 / 35.4  | 77 / 1359 / 23.5  |
| checks     | 52 / 1206 / 38.9   | 46 / 1163 / 19.3  |
| game-tests | 95 / 2244 / 44.2   | 84 / 2130 / 26.8  |

Behaviour that now has no test: setup's cold import when the sibling's cache can't be read; a pinned project's copy of a tracked path holding a tab; the warning when a private project can't be reflinked; the cap of 500 on kept passes; job evidence refusing a record from before per-file digests; the refusal of a Bun older than 1.4; the note on a passing tests.command run that its claim took the whole memory budget (#213; the failing run's is kept); doctor's GPU, memory and install-command lines; the width of help lines.

Red checks, each by breaking the source, then restoring it: slot-waits, copy-packages, source, test-limit.

Unused now: `refusal` and `refusalOf` in tests/support/refusals.ts. Exports used only in their own file now: `usageWidth` (core/usage.ts), `readMountTable` (engine/runtime-folder.ts), `packageFolder` (entry-point.ts), `recipeLine` (scenario/list.ts), `lintScripts` (verify/source.ts).

## Files

Counts include skipped tests. "File gone" means its last test went.

| File                        | Before | After | What went, and why                                                                                              |
| --------------------------- | ------ | ----- | --------------------------------------------------------------------------------------------------------------- |
| cli                         | 25     | 19    | held by no-engine or another row; a throw of a non-Error, an extra stdin row and a kindless hook reached a line |
| no-engine                   | 215    | 4     | a test per command became one loop over help and schemas, one over mistakes; same calls, same asserts           |
| registry                    | 5      | 4     | pinned the order of the help list                                                                               |
| change/change-git           | 3      | 2     | wording                                                                                                         |
| change/change-set           | 20     | 18    | an empty set's wording; refusals now by code                                                                    |
| change/loads                | 2      | 1     | line only                                                                                                       |
| change/mark                 | 17     | 16    | an empty set's wording; refusals now by code                                                                    |
| change/merge-base           | 3      | 2     | the same branch as its other test                                                                               |
| change/reach                | 22     | 19    | wording, and a row on the same branch                                                                           |
| change/refusals             | 15     | 0     | file gone: fix wording; select and change-set hold the refusals                                                 |
| checks/bare-load            | 5      | 4     | held by its test through the CLI operation                                                                      |
| checks/checks               | 11     | 8     | links held by links-parity; the name rules merged into the check names test                                     |
| checks/links-parity         | 12     | 11    | every other test there names file, line and link                                                                |
| checks/scripts              | 8      | 7     | a row on the same branch                                                                                        |
| checks/texture-imports      | 6      | 6     | same tests, comparing the texture and its user, not the fix's words                                             |
| core/admission-refusals     | 7      | 6     | a row on the branch another row takes; wording relaxed                                                          |
| core/argument-shapes        | 6      | 5     | rare branch, loud and harmless                                                                                  |
| core/arguments              | 9      | 7     | held by operation-contracts and argument-shapes                                                                 |
| core/claim-lost             | 2      | 1     | wording of a duration                                                                                           |
| core/command                | 8      | 3     | help wording, held by no-engine's loop where it matters                                                         |
| core/commit-guard-refusals  | 4      | 0     | file gone: refusals held by the staged and merge-dirty tests                                                    |
| core/descriptions           | 5      | 0     | file gone: help wording; its schema-file check is now core/profile-schema                                       |
| core/desktop-display        | 9      | 8     | only proved the stand-in environment                                                                            |
| core/editors                | 9      | 8     | line only                                                                                                       |
| core/engine-claims          | 3      | 2     | held by the other claim tests                                                                                   |
| core/engine-version         | 7      | 5     | "not found" rows reached a rare branch                                                                          |
| core/entry-point            | 1      | 0     | file gone: every CLI run proves it                                                                              |
| core/environment            | 8      | 5     | platform stand-ins, and the wording of a refused Bun                                                            |
| core/error-message          | 1      | 0     | file gone: trivial helper                                                                                       |
| core/foreground-slot-wait   | 2      | 1     | two rows on one branch, now one                                                                                 |
| core/forwarded-refusals     | 16     | 0     | file gone: fix wording; the managed-mode rows are now engine/managed-mode                                       |
| core/history-file           | 2      | 1     | line only                                                                                                       |
| core/lease-contracts        | 4      | 4     | same tests, asserting that the lease waits differ, not a list of which                                          |
| core/lease-owner            | 2      | 1     | wording                                                                                                         |
| core/locks                  | 6      | 5     | the handed-over lease is held by claim; the no-limit waiter waits on the queue, not 200 ms                      |
| core/memory-claims          | 5      | 4     | same branch as another row                                                                                      |
| core/narrow                 | 2      | 0     | file gone: trivial helper                                                                                       |
| core/on-path                | 1      | 0     | file gone: trivial helper                                                                                       |
| core/operation-contracts    | 20     | 14    | help and schema output held by no-engine; the rest by arguments                                                 |
| core/operation-names        | 5      | 3     | a removed name, and a pass-through line                                                                         |
| core/pinned-sources         | 12     | 11    | rare branch                                                                                                     |
| core/profile-schema         | 0      | 1     | new: the published schema file still equals the source schema                                                   |
| core/readable-path          | 4      | 3     | wording                                                                                                         |
| core/render                 | 8      | 7     | layout                                                                                                          |
| core/render-values          | 6      | 0     | file gone: output layout, held by render                                                                        |
| core/slot-pool              | 3      | 2     | a default against its own literal                                                                               |
| core/slot-waits             | 1      | 1     | same tests; steps a fake clock in place of a 6 s wait                                                           |
| core/slots                  | 9      | 8     | doctor wording                                                                                                  |
| core/usage                  | 160    | 1     | a test per command became one loop: no word of a description is lost; the width check went                      |
| engine/display              | 12     | 9     | held by run-display and display-edges                                                                           |
| engine/display-edges        | 4      | 2     | line only, and the same branch as display's NVIDIA tests                                                        |
| engine/engine-project       | 2      | 1     | wording                                                                                                         |
| engine/gpu-lease            | 2      | 1     | tested the test setup                                                                                           |
| engine/mac-embedded         | 2      | 1     | platform stand-in                                                                                               |
| engine/managed-mode         | 0      | 4     | new: one refused engine flag per command, and one that passes                                                   |
| engine/memory               | 15     | 12    | doctor wording, and stand-ins for the scope                                                                     |
| engine/oversize-claim       | 3      | 2     | wording of the fix                                                                                              |
| engine/pinned-project       | 8      | 6     | a warning's text, and a rethrow                                                                                 |
| engine/run-display          | 10     | 9     | held by the display plan test                                                                                   |
| engine/run-edges            | 3      | 1     | line only                                                                                                       |
| engine/run-grep             | 4      | 3     | held by the failed run's grep test                                                                              |
| engine/run-lease            | 2      | 1     | held by runs, which holds the lease for network run                                                             |
| engine/run-output           | 7      | 5     | wording                                                                                                         |
| engine/runtime-folder       | 6      | 4     | line only, and held by the crash-leftovers tests                                                                |
| engine/sway-server          | 1      | 0     | file gone: pinned an argument list                                                                              |
| engine/sweep-text           | 1      | 0     | file gone: layout                                                                                               |
| engine/version              | 11     | 8     | rows on one branch; wording                                                                                     |
| engine/visuals              | 11     | 8     | wording, and argument lists of a mocked montage                                                                 |
| format/check-in-parts       | 10     | 7     | rows on one branch, and a line-only case                                                                        |
| format/sized-format         | 6      | 5     | rare branch                                                                                                     |
| game-tests/gut-runs         | 12     | 11    | #213's success half: #291 keeps the same claim on the failing run                                               |
| game-tests/gut-shards       | 9      | 8     | held by the shard that never starts                                                                             |
| game-tests/junit            | 3      | 2     | rare branch                                                                                                     |
| game-tests/scratch          | 1      | 0     | file gone: gut-runs and gut-shards hold it                                                                      |
| game-tests/script-functions | 6      | 5     | a call count                                                                                                    |
| game-tests/shard-failures   | 9      | 8     | line only                                                                                                       |
| game-tests/stacks           | 5      | 4     | platform stand-in; no longer pins the order                                                                     |
| game-tests/test-cases       | 7      | 7     | same tests, relaxed from exact lines                                                                            |
| game-tests/test-function    | 6      | 4     | a listing, and held by test-cases' replay test                                                                  |
| game-tests/test-functions   | 3      | 1     | wording                                                                                                         |
| game-tests/test-limit       | 1      | 1     | same test, on the relation, not the numbers                                                                     |
| jobs/cancel-unverified      | 1      | 0     | file gone: wording                                                                                              |
| jobs/evidence-artifacts     | 7      | 5     | rare branches                                                                                                   |
| jobs/job-evidence           | 10     | 7     | wording, and a record format no longer written                                                                  |
| jobs/retention              | 9      | 8     | rare branch                                                                                                     |
| jobs/start                  | 10     | 8     | the same branch as the SIGTERM row; held by operation-names                                                     |
| jobs/view                   | 9      | 7     | wording, and held by the tail tests                                                                             |
| jobs/wait                   | 8      | 7     | the same branch as the ended-job test                                                                           |
| output/refusals             | 9      | 0     | file gone: fix wording; the refusals are held by the output and sheet tests                                     |
| scenario/affected           | 13     | 11    | wording of the counts                                                                                           |
| scenario/budget             | 4      | 3     | wording                                                                                                         |
| scenario/contracts          | 10     | 10    | same tests, not pinning the manifest's name order                                                               |
| scenario/copies             | 18     | 15    | headlessClients merged into the headless test; --fixed-fps held by run-shapes and video                         |
| scenario/copy-endings       | 7      | 6     | held by the --seed test in scenarios; cancel waits on the client's log, not 300 ms                              |
| scenario/descriptions       | 6      | 0     | file gone: help wording                                                                                         |
| scenario/forwarded-flags    | 1      | 0     | file gone: wording; argument parsing holds the refusal                                                          |
| scenario/gpu                | 6      | 6     | same tests; the first plays the render half alone                                                               |
| scenario/limits-and-list    | 4      | 0     | file gone: wording                                                                                              |
| scenario/recipes            | 5      | 2     | list layout                                                                                                     |
| scenario/refusal-edges      | 3      | 2     | wording                                                                                                         |
| scenario/report             | 12     | 11    | wording                                                                                                         |
| scenario/report-edges       | 4      | 0     | file gone: layout; report holds the failures                                                                    |
| scenario/run-selection      | 6      | 5     | wording                                                                                                         |
| scenario/run-shapes         | 2      | 1     | held by the replay tests                                                                                        |
| scenario/scenarios          | 12     | 11    | held by the --no-shots refusal                                                                                  |
| scenario/shot-stems         | 1      | 1     | same test, asserting distinct names, not the names                                                              |
| scenario/video-tools        | 4      | 3     | rare branch                                                                                                     |
| selftest/checks             | 3      | 2     | platform stand-in                                                                                               |
| selftest/fixture            | 3      | 0     | file gone: line only                                                                                            |
| selftest/selftest           | 14     | 8     | option plumbing and wording                                                                                     |
| selftest/tally              | 18     | 13    | layout                                                                                                          |
| setup/doctor-install        | 20     | 4     | a list of commands against itself, by package manager                                                           |
| setup/doctor-report         | 2      | 1     | wording                                                                                                         |
| setup/guard                 | 6      | 5     | wording                                                                                                         |
| setup/hooks                 | 25     | 20    | rows on branches others take; the passes held by the recognised-commands test                                   |
| setup/runtime-probes        | 3      | 1     | three rows on one branch, now one                                                                               |
| setup/seed-cache            | 9      | 8     | rare branch                                                                                                     |
| setup/setup                 | 5      | 2     | held by hooks-install, which now installs in process, not by a CLI start each                                   |
| setup/setup-extension       | 6      | 5     | wording                                                                                                         |
| verdict/verdict             | 13     | 9     | layout and rare branches                                                                                        |
| verify/assert-contained     | 4      | 3     | the same refusal as another test, by the wording of its fix                                                     |
| verify/busy                 | 4      | 3     | line only                                                                                                       |
| verify/copy-packages        | 4      | 1     | platform stand-ins; the copy itself is held by staged-files; the failure runs on the real platform              |
| verify/gate-reuse           | 2      | 2     | same tests, relaxed from exact lines                                                                            |
| verify/pass-edges           | 8      | 4     | rare branches, and a constant                                                                                   |
| verify/source               | 6      | 1     | override rows merged into one test                                                                              |
| verify/staged-helpers       | 3      | 1     | wording and a rethrow                                                                                           |
| verify/staged-tree          | 16     | 15    | held by staged-cache                                                                                            |
| verify/staged-tree-shapes   | 6      | 4     | rare branches                                                                                                   |
| verify/steps                | 4      | 4     | same tests, without the 150 ms sleep                                                                            |
| verify/steps-text           | 1      | 0     | file gone: layout                                                                                               |
| workers/mcp                 | 7      | 6     | line only                                                                                                       |
| workers/wait-for-discovery  | 10     | 9     | rare branch                                                                                                     |

Also relaxed or trimmed, with the same count: change/select, core/claim, engine/guards, format/format, jobs/jobs, jobs/tally, scenario/affected-deleted, scenario/mac-copies, scenario/pacing, scenario/play-times, setup/hooks-install. Files whose test count did not change, those included: change/change-side, change/place, change/select, change/sidecar-renames, change/subfolder, change/untracked-vanished, checks/members-timeout, checks/no-scripts, checks/strict-warnings, checks/type-check, checks/types-failed, core/claim, core/claim-holders, core/claim-sizes, core/disk, core/engine-admission, core/engine-errors, core/engine-floor, core/extensions, core/godot-args, core/godot-data, core/known-errors, core/named-files, core/project-operation, core/queue-tickets, core/run-environment, core/side-by-side, core/staged-registry, core/staged-shim, core/subfolder-refusal, core/subfolder-workspace, core/uncommitted, core/waits-unwatched, core/waits-wake, core/workspace-contracts, engine/contact-sheet, engine/godot-contracts, engine/gpu-driver-mismatch, engine/guards, engine/log, engine/mac-display, engine/mac-focus, engine/network-run, engine/network-run-close, engine/run-stops, engine/runs, engine/sweep-verdict, engine/wayland, engine/x-display, format/format, format/json-sort, format/rewrap, game-tests/budget, game-tests/hung-runs, game-tests/merge-tests, game-tests/pending-failures, game-tests/reached-tests, game-tests/reference-graph, game-tests/select, game-tests/shard-plan, game-tests/shards, jobs/cancel, jobs/contracts, jobs/jobs, jobs/pending, jobs/queue, jobs/tally, leftovers, output/output-path, output/spill, scenario/affected-deleted, scenario/godot-rendered, scenario/join, scenario/mac-copies, scenario/no-sound-engine, scenario/pacing, scenario/pinned-driver, scenario/plan-overrides, scenario/play-beside, scenario/play-needs, scenario/play-times, scenario/refusals, scenario/registry, scenario/reuse, scenario/round, scenario/run-verdict, scenario/shot-folder, scenario/side-by-side, scenario/stall, scenario/stall-watch, scenario/turns, scenario/turns-headless, scenario/under-lease, scenario/user-data, scenario/video, scenario/video-without-ffmpeg, scenario/worker-death, selftest/verdicts, setup/concluding-merge, setup/extension-standings, setup/gate-tools, setup/hook-commands, setup/hooks-install, setup/shell-segments, taken-name, verdict/extension-verdict, verify/absolute-files, verify/checkout-tree, verify/content-time, verify/engine-gate, verify/engine-steps, verify/key-time, verify/lfs-pointer, verify/passes, verify/recorded-times, verify/restat-index, verify/staged, verify/staged-cache, verify/staged-cache-edges, verify/staged-files, verify/staged-merge, verify/verify-steps, workers/relay, workers/run-memory, workers/workers.
