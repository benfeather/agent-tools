# vitest-setup

The Vitest config engine-runtime, blender-cli and godot-cli share (`packageConfig` in `src/config.ts`): Vitest through Bun, forks, and the real temp path. A package's config names only what is its own, such as its setup files. `--shard` deals the files out in turn by path (`src/shards.ts`), so CI's halves take about as long as each other.

A test that needs a module loaded anew loads it with `freshLoad` (`src/fresh-load.ts`).

## Waits

The gate gives the same result on a loaded machine as on a quiet one, so no test's verdict hangs on how fast it ran. `src/waits.ts` (`@agent-tools/vitest-setup/waits`) owns the limits, for every suite:

- **Wait for an event**: `until(probe)` polls for the state the test needs next. A sleep, or a limit of the test's own, is a guess at how fast the machine is.
- **A limit the test isn't about** is `waitLimitMs`, passed to whatever takes a timeout: it ends what hangs, and no load reaches it. `testLimitMs` is longer, so a hang names what never came.
- **A deadline the test is about** is brought on once the state it needs is there, by stepping the clock (vitest's fake `Date`, or engine-runtime's `steppedClock`), or is short where nothing else can end the run.
- **"At once"** is a wait longer than the test that the call must not take, never a number of milliseconds it must beat.

`scripts/under-load.sh COMMAND` runs a command beside 2 busy processes per core, to prove it.
