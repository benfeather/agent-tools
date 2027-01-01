#!/usr/bin/env bun
import { join, relative } from 'node:path'
import { parseArgs } from 'node:util'

import { withCondition } from './build-condition.ts'
import {
  chosenHarness,
  chosenNumber,
  chosenTurns,
  EFFORTS,
  gradingOptions,
  oneOf,
  TIERS,
  UsageError,
} from './cli-options.ts'
import { EvalsError } from './evals-error.ts'
import { gradeFixture } from './grade-fixture.ts'
import { loadFixture } from './load-fixture.ts'
import { machine } from './machine.ts'
import { runFixture } from './run-fixture.ts'
import { USAGE } from './usage.ts'

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    fixture: { type: 'string' },
    cases: { type: 'string' },
    proofs: { type: 'string' },
    baselines: { type: 'string' },
    condition: { type: 'string' },
    harness: { type: 'string' },
    runs: { type: 'string' },
    worktree: { type: 'string' },
    plant: { type: 'string', multiple: true, default: [] },
    skills: { type: 'string' },
    commit: { type: 'string' },
    as: { type: 'string' },
    grader: { type: 'string' },
    pair: { type: 'string' },
    pool: { type: 'string' },
    lean: { type: 'boolean', default: false },
    orders: { type: 'string' },
    instruct: { type: 'string' },
    trigger: { type: 'string' },
    tier: { type: 'string' },
    effort: { type: 'string' },
    count: { type: 'string' },
    margin: { type: 'string' },
    'no-judge': { type: 'boolean', default: false },
    'new-runs': { type: 'string' },
    judgements: { type: 'string' },
    graded: { type: 'string' },
    help: { type: 'boolean', default: false },
  },
})

try {
  if (values.help) {
    console.log(USAGE)
  } else if (positionals[0] === 'scorecard' && values.pool !== undefined) {
    const { pool: dirs, pair, runs: runsDir } = values
    if (pair === undefined || runsDir === undefined || values.fixture !== undefined) {
      throw new UsageError('--pool needs --pair and --runs, and takes the place of --fixture')
    }
    const { gradePool } = await import('./grade-pool.ts')
    const fixtures = await Promise.all(dirs.split(',').map((dir) => loadFixture(dir, machine.exec)))
    const { pool, report } = await gradePool(fixtures, pair.split(','), {
      runsDir,
      context: { ...machine, ...gradingOptions(values) },
    })
    console.log(report)
    process.exitCode = pool.cohorts.some(({ stopped }) => stopped.length > 0) ? 1 : 0
  } else if (positionals[0] === 'scorecard') {
    if (values.fixture === undefined || values.runs === undefined) {
      throw new UsageError('--fixture and --runs are required')
    }
    const { scorecard, report } = await gradeFixture(
      await loadFixture(values.fixture, machine.exec),
      values.runs,
      { ...machine, ...gradingOptions(values) },
      values.pair?.split(','),
    )
    console.log(report)
    process.exitCode = scorecard.cohorts.some(({ stopped }) => stopped !== null) ? 1 : 0
  } else if (positionals[0] === 'pilot') {
    const { fixture, runs } = values
    if (fixture === undefined || runs === undefined) {
      throw new UsageError('--fixture and --runs are required')
    }
    const { pilotCommand } = await import('./pilot-command.ts')
    const { report, ok } = await pilotCommand(
      { ...values, fixture, runs },
      { context: machine, harnessNamed: chosenHarness, notify: console.error },
    )
    console.log(report)
    process.exitCode = ok ? 0 : 1
  } else if (positionals[0] === 'prove') {
    const { cases, runs, condition } = values
    if (cases === undefined || runs === undefined || condition === undefined) {
      throw new UsageError('--cases, --condition and --runs are required')
    }
    const { proveCommand } = await import('./prove-command.ts')
    const { report, ok } = await proveCommand(
      { ...values, cases, runs, condition },
      { context: machine, harnessNamed: chosenHarness, notify: console.error },
    )
    console.log(report)
    process.exitCode = ok ? 0 : 1
  } else if (positionals[0] === 'forecast' && values.proofs !== undefined) {
    if (values.runs === undefined || values.fixture !== undefined) {
      throw new UsageError('--proofs needs --cases and --runs, and takes the place of --fixture')
    }
    const { forecastProofs } = await import('./forecast-proofs.ts')
    const size = {
      proofs: chosenNumber('proofs', values.proofs),
      cases: chosenNumber('cases', values.cases),
      graded: chosenNumber('graded', values.graded ?? '0'),
    }
    if (size.graded > size.cases) throw new UsageError('--graded is at most --cases')
    console.log(await forecastProofs(values.runs, size))
  } else if (positionals[0] === 'forecast') {
    if (values.fixture === undefined || values.runs === undefined) {
      throw new UsageError('--fixture and --runs are required')
    }
    const { forecast } = await import('./forecast.ts')
    const { name } = await loadFixture(values.fixture, machine.exec)
    const left = {
      runs: chosenNumber('new-runs', values['new-runs']),
      judgements: chosenNumber('judgements', values.judgements),
    }
    console.log(await forecast(join(values.runs, name), left))
  } else if (positionals[0] === 'recheck') {
    if (values.fixture === undefined || values.runs === undefined) {
      throw new UsageError('--fixture and --runs are required')
    }
    const { recheckCommand } = await import('./recheck-command.ts')
    console.log(await recheckCommand(values.fixture, values.runs, machine))
  } else if (positionals[0] === 'ask-checks') {
    if (values.fixture === undefined || values.worktree === undefined) {
      throw new UsageError('--fixture and --worktree are required')
    }
    const { askChecksCommand } = await import('./ask-checks-command.ts')
    console.log(await askChecksCommand(values.fixture, values.worktree, machine))
  } else if (positionals[0] === 'grader-inputs') {
    if (values.fixture === undefined || values.runs === undefined) {
      throw new UsageError('--fixture and --runs are required')
    }
    const { graderInputsCommand } = await import('./grader-inputs-command.ts')
    process.stdout.write(await graderInputsCommand(values.fixture, values.runs, machine.exec))
  } else if (positionals[0] === 'seal') {
    const { whyUnsealed } = await import('./why-unsealed.ts')
    const refusal = await whyUnsealed(chosenHarness(values.harness), machine)
    console.log(refusal ?? 'agents run sealed here')
    process.exitCode = refusal === null ? 0 : 1
  } else {
    if (positionals[0] !== 'run')
      throw new UsageError(
        'the commands are run, seal, scorecard, prove, pilot, forecast, recheck, ask-checks and grader-inputs',
      )
    if (
      values.fixture === undefined ||
      values.condition === undefined ||
      values.runs === undefined
    ) {
      throw new UsageError('--fixture, --condition and --runs are required')
    }
    const { interruptible } = await import('./interrupt.ts')
    const harness = chosenHarness(values.harness)
    const fixture = await loadFixture(values.fixture, machine.exec)
    const tier = oneOf('tier', values.tier ?? 'standard', TIERS)
    const effort = oneOf('effort', values.effort ?? 'medium', EFFORTS)
    const maxTurns = chosenTurns(values.trigger)
    const { condition: chosen, plant, runs, skills, commit, as, instruct } = values
    const { dir, run, ending } = await withCondition(
      { condition: chosen, plant, skills, commit, as, instruct },
      fixture,
      (condition) =>
        interruptible((stop) =>
          runFixture(
            { fixture, condition, harness, tier, effort, runsDir: runs, maxTurns },
            { ...machine, stop },
          ),
        ),
    )
    const { record, activation } = run
    console.log(relative(process.cwd(), dir))
    console.log(
      `exit ${record.exitCode}, ${ending.text}, ${record.turns ?? 'unknown'} turns, ` +
        `${record.tokens?.output ?? 'unknown'} output tokens, cost ${record.costUsd ?? 'n/a'}, ${activation.length} skill files opened`,
    )
    if (record.sealRefusal !== null) console.error(`not sealed: ${record.sealRefusal}`)
    process.exitCode = ending.ok ? 0 : 1
  }
} catch (error) {
  if (error instanceof UsageError) {
    console.error(`${error.message}\n\n${USAGE}`)
    process.exitCode = 2
  } else if (error instanceof EvalsError) {
    console.error(
      `skill-evals could not run (${error.reason}): ${error.message}`,
      error.cause ?? '',
    )
    process.exitCode = 2
  } else {
    throw error
  }
}
