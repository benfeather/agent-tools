import { BUILT_CONDITIONS } from './build-condition.ts'
import { EFFORTS, ORDERS, TIERS } from './cli-options.ts'
import { graderFor, HARNESSES } from './harnesses/all.ts'

/** Who grades each harness's runs by default, a line each. */
const GRADER_LINES = [...HARNESSES.keys()]
  .map(
    (name) =>
      `${name} runs are graded by ${graderFor(name).name} on ${graderFor(name).models.standard}`,
  )
  .join(',\n')

/** What `skill-evals --help` prints. */
export const USAGE = `Usage: skill-evals run --fixture <dir> --condition <${BUILT_CONDITIONS.join('|')}|dir>
                       --harness <${[...HARNESSES.keys()].join('|')}> --runs <dir>
                       [--skills <dir>] [--commit <rev>] [--as <name>] [--plant <skill-dir>]...
                       [--instruct <line>] [--tier <${TIERS.join('|')}>] [--effort <${EFFORTS.join('|')}>]
                       [--trigger <turns>]

Runs the fixture's prompt once, headlessly, in a clone of its repo at the pinned
commit, with a HOME holding only the condition's skills and instructions. Writes
a run folder under <runs>/<fixture>/ and prints its path. Tier defaults to
standard, effort to medium. none and upstream are built from the pinned sources
this package ships in conditions/; ours from --skills, a committed skills folder
at its repo's HEAD (default: skills/ at the root of the current repo), or at
--commit. --as names that build, so one cohort can hold two: --as current
--commit <rev>, and --as rewritten. --plant adds a skill folder to a built
condition, and --instruct a line to its user-level instructions; any other
--condition is a condition folder. A fixture's "headlessLine" replaces a built
condition's shared instructions. The harness's
credential comes from the environment: CLAUDE_CODE_OAUTH_TOKEN (claude
setup-token) or ANTHROPIC_API_KEY for claude, CODEX_API_KEY or
CODEX_ACCESS_TOKEN for codex, XAI_API_KEY for grok. Without one, codex and grok
run on their CLI's own login. The agent is sealed: it sees its clone, its HOME and
its programs, and nothing else of the machine. Without Nix, or on Linux without
bwrap, the run is made unsealed, and says so on stderr and in run.json.
--trigger makes a trigger run: the agent is stopped after that
many turns, and activation.json says which skills it had opened. run.json marks it,
and scorecard leaves it out. A signal stops the agent and records the run as interrupted,
which no scorecard grades.

       skill-evals seal --harness <harness>

Exits 0 when this machine can seal the harness's agents, and 1, saying why, when
it can't.

       skill-evals scorecard --fixture <dir> --runs <dir> [--grader <harness>:<model>]
                             [--pair <condition>,<condition>] [--lean]
                             [--orders <${ORDERS.join('|')}>]
       skill-evals scorecard --pool <dir>,<dir>... --pair <condition>,<baseline>
                             --runs <dir> [--grader ...] [--lean] [--orders ...]

Grades every run of the fixture under <runs>/<fixture>/: replays the fixture's
checks and counts on each run that has no recorded results, has a grader judge each
cross-condition pair of runs blind, at medium effort, and writes scorecard.json and
scorecard.md there. Prints the scorecard. Refuses runs made under another
prompt, rubric, keep rule, checks, check scripts, counts or headlessLine. Needs the grader's credential.
A check that asks a question is answered by the default grader, whatever --grader
says. When it can't answer, the command exits 2 and that run's checks stay unrecorded.
A fixture with "graderSeesRun": true also shows the grader each run's final
reply and the commands it ran. Each settled pair gets a Why section: what the
preferred side did that the other did not, from one more grader call.
${GRADER_LINES},
unless --grader names one for every run, such as codex:gpt-6.3-astra. Verdicts
are kept per grader, so changing it asks for them all again.
--lean asks each judgement of a Claude grader in one model call, with no tools and
no prompt cache, for about two thirds of the cost. Its verdicts and the default
call's share one log, so each reuses the other's. A Codex grader refuses it.
Each pair is judged once, alternating which side each run is shown on, so that each
condition is change A in half the pairs. --orders both judges it once each way, for
twice the judgements, and reuses those made in one. Without --orders, a cohort
already judged in both keeps them.
--pair grades the runs of two conditions alone, into scorecard-<one>-vs-<other>
files of their own: by the keep rule when one is its baseline, else as its tie
pair, leaving the fixture's registration as it is.
--pool, in place of --fixture, takes several fixtures and gives one verdict over them:
--pool <dir>,<dir>... --pair <condition>,<baseline> grades that pair of each fixture as
above, then applies the keep rule to the mean of their scores, with the runs relabelled
only within their fixture, and pools the behaviour counts of one name. Each fixture
counts the same, however many runs it has, and all must share one keep rule. Prints
each fixture's row and the pooled one, and writes pool-<condition>-vs-<baseline> files
in <runs>, over the pair's pool before. Cases whose keep rule says who decides get a
verdict only as the proof prove registered in <runs>: any other pool of them is marked
exploratory, has no verdict, and goes to pool-…-exploratory files.
A grader that fails 3 judgements in a row, as on a usage limit, is stopped and its
remaining judgements skipped; the other grader's cohorts are still graded, and the
command exits 1. Rerun it later to ask only for the skipped and failed judgements.

       skill-evals prove --cases <dir>,<dir>... --condition <name|dir> --runs <dir>
                         [--baselines <dir>] [--harness <harness>] [--tier <tier>]
                         [--effort <effort>] [--skills <dir>] [--commit <rev>] [--as <name>]
                         [--plant <skill-dir>]... [--instruct <line>]
                         [--grader <harness>:<model>] [--lean] [--orders ...]

Proves a condition against its cases' baseline. Says first how many runs are still to
make and what they will cost, then makes them one after another and prints one verdict
over all the cases, as scorecard --pool does. Each condition of a case gets two runs,
and a third where its checks decide and the two differ on one. Recorded runs count, so
a proof cut short goes on where it stopped. Each case's keep rule must say who decides:
"by": "checks", which asks no grader, or "by": "grader". --baselines keeps the
baseline's runs in a folder other proofs of the same cases borrow from. Registers the
cases, their schedule and what their runs are made of in the runs folder before the
first run; refuses other cases there later, runs of another version of the condition or
of the harness's CLI, and an agent it can't seal. Defaults to claude, standard and
medium. Stops at a run that failed.

       skill-evals pilot --fixture <dir> --runs <dir> [--condition <name|dir>]
                         [--count <runs>] [--margin <margin>]
                         [--harness <harness>] [--tier <tier>] [--effort <effort>]
                         [--grader <harness>:<model>] [--no-judge]

Admits a task before a cohort is paid for, from --count runs (default 6) of one
condition (default none). Reads the condition's recorded runs, and makes only those
missing, as run does. Prints how often each check passed and each counted behaviour
happened, flagging a task whose checks all pass and whose counts never vary; judges
each pair of the runs once, leanly for a Claude grader; and from how the verdicts vary
prints what a cohort of each size can tell, and the fewest runs per condition that find
--margin (default 0.3) four times in five at a two-sided 5%, or no size when the grader
tied every pair. Then its cost, and a forecast for that cohort. Writes
pilot-<condition>.json beside the runs, with that size as "recommended".
Pilot no skills to admit the task, then the candidate condition: a cohort needs the
larger size, which the second pilot prints with the condition that set it, from the
pilots there of the same fixture, model, effort and margin.
--no-judge is for a task decided by its checks and counts alone: it asks no grader about
the runs, says whether they admit the task or flag it, and records no size. It writes over
the condition's earlier pilot; the verdicts stay recorded, so pilot without it for the size.
--harness, --tier and --effort choose among recorded runs of several, and set what
new runs are made with (default claude, standard, medium) when none is recorded;
otherwise new runs are like the recorded ones. --skills, --commit, --as, --plant and
--instruct build the condition as for run. Exits 1 when the grader was stopped or too
few verdicts could be read; rerun it to ask only for the judgements still missing.

       skill-evals forecast --fixture <dir> --runs <dir>
                            --new-runs <number> --judgements <number>

Prints what that many more runs and judgements of the fixture will cost, at the mean
cost of those recorded under <runs>/<fixture>/, or that none there gives a price.
Starts nothing.

       skill-evals forecast --proofs <number> --cases <number> --runs <dir>
                            [--graded <number>]

Prints what that many proofs of that many cases each will cost and how long their agents
will take, at two runs a condition and at three, for each harness, model and effort of the
decision cases recorded under <runs>. --graded is how many of a proof's cases a grader
decides (default 0): adds their judgements, in one order each, and a summary each. Starts nothing.

       skill-evals recheck --fixture <dir> --runs <dir>

Replays the fixture's checks and behaviour counts on its recorded runs, for one
that misread the outcome or gave way on a busy machine, or a count just declared,
and records what they find beside what they found before. Runs made before the
checks or counts changed are amended to them, and scorecard then grades them, naming the amendment, on the judgements they have.
Runs recorded before the prompt was registered are amended too, if the commits that fit them
hold one prompt.
Refuses, changing nothing, when the prompt, rubric, keep rule, graderSeesRun or
headlessLine changed too, or when no commit of the fixture's repo holds the version a run was made
under. When no run needs amending, replays every run's. Existing scorecards
and pools are renamed superseded-<time>-…; make them again with scorecard. Needs the
grader's credential only when a check asks a question.

       skill-evals ask-checks --fixture <dir> --worktree <dir>

Asks the fixture's asked checks about a worktree, as they are asked about a Claude run's,
and prints their results as JSON. Each ask is a live call, and needs the default
grader's credential.

       skill-evals grader-inputs --fixture <dir> --runs <dir>

Prints the grader's whole input for every cross-condition pair of the fixture's recorded
runs, one JSON line each: {a, b, input}, a and b being run folders' names. Judges
nothing and costs nothing.`
