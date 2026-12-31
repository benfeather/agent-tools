import { mean } from './averages.ts'
import { failedEmpty } from './failed-runs.ts'
import { dollars } from './format-cost.ts'
import type { RunsSoFar, StoredRun } from './read-runs.ts'
import { costOf } from './run-cost.ts'
import { type RunsWanted, SCHEDULE } from './run-schedule.ts'

/** What a run of each condition cost on average, and how long it took. */
interface Price {
  /** Dollars a run, or null when no recorded run says. */
  readonly usd: number | null
  /** Milliseconds of agent time a run, or null when none says. */
  readonly ms: number | null
  /** The recorded runs that set it. */
  readonly basis: string
  /** How many recorded runs cost an amount nobody knows. */
  readonly unknown: number
}

/**
 * Averages what is known of each group, then the groups, so a condition with more runs weighs no more.
 *
 * @param groups - Each group's values, null where unknown.
 * @returns The average, or null when a group is wholly unknown or there is none.
 */
function meanOfMeans(groups: readonly (readonly (number | null)[])[]): number | null {
  const known = groups.map((group) => group.filter((value) => value !== null))
  return known.length === 0 || known.some((group) => group.length === 0)
    ? null
    : mean(known.map((group) => mean(group)))
}

/**
 * What a run and its asked checks cost.
 *
 * @param run - The run.
 * @returns The dollars, or null when some of them are unknown.
 */
function fullCost(run: StoredRun): number | null {
  const { usd, unknown } = costOf([{ run, checks: run.checks.at(-1)?.results ?? [] }])
  return unknown > 0 ? null : usd
}

/**
 * Prices a run at what the recorded ones cost.
 *
 * @param recorded - The recorded runs, of one harness, model and effort.
 * @returns The price.
 */
function priceOf(recorded: RunsSoFar): Price {
  // A usage limit stops an agent before it costs anything, which would drag the mean down.
  const runs = recorded.runs.filter((run) => !failedEmpty(run))
  const groups = [...Map.groupBy(runs, ({ record }) => record.condition)]
  const costs = groups.map(([, made]) => made.map((run) => fullCost(run)))
  return {
    usd: meanOfMeans(costs),
    ms: meanOfMeans(groups.map(([, made]) => made.map(({ record }) => record.durationMs ?? null))),
    basis: groups.map(([condition, made]) => `${condition} ${made.length}`).join(', '),
    unknown: [...runs, ...recorded.interrupted].filter((run) => fullCost(run) === null).length,
  }
}

/**
 * Says what a number of runs will take.
 *
 * @param count - How many.
 * @param price - What each takes.
 * @returns The text, such as `840 runs, about $63.00 and 3.1 h of agent time`.
 */
function takes(count: number, price: Price): string {
  const { usd, ms } = price
  const cost = usd === null ? 'an unknown cost (no recorded run says)' : dollars(count * usd)
  const hours = ms === null ? '' : ` and ${((count * ms) / 3_600_000).toFixed(1)} h of agent time`
  return `${count} runs, ${usd === null ? 'at' : 'about'} ${cost}${hours}`
}

/**
 * Forecasts a proof's runs at the mean cost and time of recorded ones, their asked checks' cost
 * included, each condition weighing the same.
 *
 * @param wanted - The runs to make.
 * @param recorded - The recorded runs, of one harness, model and effort.
 * @returns One line: the runs' cost and time, the most they can come to, and what set the price.
 */
export function proofForecast(wanted: RunsWanted, recorded: RunsSoFar): string {
  const { runs, most } = wanted
  if (most === 0) return 'no runs'
  const price = priceOf(recorded)
  return [
    takes(runs, price),
    ...(most === runs ? [] : [`at most ${takes(most, price)}, should each need a third run`]),
    ...(price.basis === '' ? [] : [`priced by the runs recorded (${price.basis})`]),
    ...(price.unknown === 0
      ? []
      : [`${price.unknown} of the recorded cost an amount nobody knows, and set no price`]),
  ].join('; ')
}

/** The size of a set of proofs, each of one condition against its baseline. */
export interface ProofsSize {
  readonly proofs: number
  /** Cases a proof. */
  readonly cases: number
}

/**
 * Counts the runs of a set of proofs: of every case, two conditions, each on its schedule.
 *
 * @param size - The proofs.
 * @returns The runs.
 */
export function proofRuns(size: ProofsSize): RunsWanted {
  const sides = size.proofs * size.cases * 2
  return { runs: sides * SCHEDULE.runs, most: sides * (SCHEDULE.runs + 1) }
}
