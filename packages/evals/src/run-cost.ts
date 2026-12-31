import type { StoredRecord } from './read-runs.ts'
import type { CheckResult } from './run-checks.ts'

/** What some runs cost, less what nobody knows. */
export interface RunCost {
  /** The dollars known, the asked checks' among them. */
  readonly usd: number
  /** How many runs, such as a killed one, cost an unknown amount more than {@link usd} counts. */
  readonly unknown: number
}

/** What a run and its checks reported of their cost. */
export interface CostedRun {
  readonly run: { readonly record: Pick<StoredRecord, 'costUsd'> }
  readonly checks: readonly CheckResult[]
}

/**
 * Adds up what runs and their asked checks cost.
 *
 * @param runs - The runs.
 * @returns The known dollars, and how many runs lack part or all of theirs.
 */
export function costOf(runs: readonly CostedRun[]): RunCost {
  const each = runs.map(({ run, checks }) => [
    run.record.costUsd ?? null,
    ...checks.flatMap((check) => ('costUsd' in check ? [check.costUsd] : [])),
  ])
  return {
    usd: each.flat().reduce<number>((sum, usd) => sum + (usd ?? 0), 0),
    unknown: each.filter((costs) => costs.includes(null)).length,
  }
}

/**
 * Adds up costs.
 *
 * @param costs - The costs.
 * @returns Their total.
 */
export function totalCost(costs: readonly RunCost[]): RunCost {
  return costs.reduce(
    (sum, { usd, unknown }) => ({ usd: sum.usd + usd, unknown: sum.unknown + unknown }),
    { usd: 0, unknown: 0 },
  )
}
