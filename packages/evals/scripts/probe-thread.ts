#!/usr/bin/env bun
// Checks the installed Claude Code and Codex on two things their docs don't promise, without a
// model call: that each carries on a thread written for it (`replay`), with its condition's skills
// and instructions still there, and that each is stopped at its turn limit. Run it after either CLI
// is updated: bun scripts/probe-thread.ts [claude|codex]...
import { mkdir, mkdtemp, realpath, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { spawnExec } from '../src/exec.ts'
import type { Harness } from '../src/harness.ts'
import { HARNESSES } from '../src/harnesses/all.ts'
import { loadCondition } from '../src/load-condition.ts'
import { readAccount } from '../src/run-account.ts'
import { type AgentOutcome, runAgent } from '../src/run-agent.ts'
import { sayingOf, type StandIn, standInApi } from './stand-in-api.ts'

const MAX_TURNS = 3

const CONDITION = join(import.meta.dirname, '../fixtures/conditions/greeting-style')

/** What the first request must hold: the thread, the prompt, and the condition's instructions and skill. */
const WANTED = {
  user: 'THREAD-ASK',
  assistant: 'THREAD-DONE',
  ran: 'echo THREAD-COMMAND',
  output: 'THREAD-OUTPUT',
  prompt: 'NEXT-PROMPT',
  instructions: 'Before editing a shell script',
  skill: 'shell-style',
}

/**
 * Points a harness at the stand-in, each in its CLI's own way.
 *
 * @param harness - The harness.
 * @param url - The stand-in's address.
 * @returns The harness, pointed there.
 */
function pointedAt(harness: Harness, url: string): Harness {
  const provider = `{ name = "probe", base_url = "${url}/v1", env_key = "CODEX_API_KEY", wire_api = "responses" }`
  const settings = ['model_provider="probe"', `model_providers.probe=${provider}`]
  const args = harness.name === 'codex' ? settings.flatMap((each) => ['--config', each]) : []
  return {
    ...harness,
    env: { ...harness.env, ANTHROPIC_BASE_URL: url },
    command: (request) => [...harness.command(request), ...args],
  }
}

/**
 * Runs a harness's CLI on a written thread against the stand-in, sealed off from the parent's
 * login.
 *
 * @param harness - The harness, pointed at the stand-in.
 * @param work - An empty folder.
 * @returns What the session showed.
 */
async function runThread(harness: Harness, work: string): Promise<AgentOutcome> {
  const cwd = join(work, 'repo')
  await mkdir(cwd)
  const { user, ran, output, assistant, prompt } = WANTED
  return runAgent(
    {
      harness,
      condition: await loadCondition(CONDITION),
      request: { prompt, model: harness.models.deep, effort: 'low' },
      cwd,
      bin: undefined,
      homeDir: join(work, 'home'),
      timeoutMs: 60_000,
      maxTurns: MAX_TURNS,
      thread: [{ user }, { ran, output }, { assistant }],
      listSkillsFirst: true,
      sealing: undefined,
    },
    {
      exec: spawnExec,
      now: () => new Date(),
      parentEnv: { PATH: Bun.env['PATH'], ANTHROPIC_API_KEY: 'none', CODEX_API_KEY: 'none' },
    },
  )
}

/**
 * Says what a session got wrong.
 *
 * @param outcome - What it showed.
 * @param bodies - The model calls it made.
 * @returns Each problem; none when all is well.
 */
function problemsWith(outcome: AgentOutcome, bodies: StandIn['bodies']): string[] {
  const { result, stoppedAtLimit, transcript } = outcome
  const ran = readAccount(result.stdout).commands.length
  const lacks = Object.values(WANTED).filter((text) => bodies[0]?.includes(text) !== true)
  // A gated CLI may make more calls before it is stopped, but none may show in what it left
  const gated = outcome.overshot > 0
  const shown = result.stdout.includes(sayingOf(MAX_TURNS + 1))
  const problems = [
    ...lacks.map((text) => `the first request lacks “${text}”`),
    ...(stoppedAtLimit ? [] : [`not stopped at its limit: exit ${result.exitCode}`]),
    ...(gated || bodies.length === MAX_TURNS
      ? []
      : [`${bodies.length} model calls, not ${MAX_TURNS}`]),
    ...(shown ? ['its transcript shows what a call past its limit said'] : []),
    ...(ran === MAX_TURNS ? [] : [`${ran} commands in its transcript, not ${MAX_TURNS}`]),
    ...(transcript.turns === null || transcript.turns < MAX_TURNS
      ? [`${transcript.turns ?? 'unknown'} turns recorded`]
      : []),
  ]
  return problems.length === 0 ? [] : [...problems, result.stderr.slice(-1000)]
}

const named = Bun.argv.slice(2)
for (const [name, harness] of HARNESSES) {
  if (harness.replay === undefined || (named.length > 0 && !named.includes(name))) continue
  const api = standInApi()
  // oxlint-disable-next-line eslint/no-await-in-loop -- one CLI at a time, so each one's output stands apart
  const work = await realpath(await mkdtemp(join(tmpdir(), 'evals-probe-thread-')))
  try {
    // oxlint-disable-next-line eslint/no-await-in-loop -- as above
    const problems = problemsWith(await runThread(pointedAt(harness, api.url), work), api.bodies)
    const verdict = problems.length === 0 ? 'carries on a thread and stops at its limit' : ''
    process.stdout.write(`${name}: ${verdict}${problems.join('\n')}\n`)
    if (problems.length > 0) process.exitCode = 1
  } finally {
    // oxlint-disable-next-line eslint/no-await-in-loop -- as above
    await Promise.all([api.stop(), rm(work, { recursive: true, force: true })])
  }
}
