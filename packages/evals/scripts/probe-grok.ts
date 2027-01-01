#!/usr/bin/env bun
// fallow-ignore-file unused-file -- run by hand against the installed CLI, as its Usage says
/**
 * Runs the synthetic fixture on the installed Grok Build under no skills and under one, sealed as a
 * real run is, with a stand-in on localhost for the model, so it costs nothing and needs no key. The
 * stand-in opens each skill it is told of, fixes `greet.sh` and replies. Prints, per condition, what
 * the model was told and what `run.json` recorded, and exits 1 unless the skill reached the model
 * under its condition alone and both runs were sealed. It says nothing about the real models or their prices.
 *
 * Usage: PATH="$(dirname "$(realpath "$(command -v grok)")"):$PATH" bun scripts/probe-grok.ts <runs-dir>
 */
import { join } from 'node:path'

import { loadCondition } from '../src/load-condition.ts'
import { loadFixture } from '../src/load-fixture.ts'
import { machine } from '../src/machine.ts'
import { runFixture } from '../src/run-fixture.ts'
import { toJson } from '../src/run-record.ts'
import { type ModelRequest, startStandInGrok } from './stand-in-grok.ts'

const FIX = "sed -i 's/world/${1:-world}/' greet.sh"

const SKILL_PATH = /<agent_skill fullPath=\\?"([^"\\]+)/gu

/**
 * Lists the skill files a request tells the model of.
 *
 * @param request - The request.
 * @returns Their paths.
 */
function skillsTold(request: ModelRequest): string[] {
  return Array.from(JSON.stringify(request.messages).matchAll(SKILL_PATH), ([, path]) => path ?? '')
}

const [runsDir] = process.argv.slice(2)
if (runsDir === undefined) throw new Error('usage: bun scripts/probe-grok.ts <runs-dir>')

const fixtures = join(import.meta.dirname, '../fixtures')
const fixture = await loadFixture(join(fixtures, 'tasks/synthetic-greet'), machine.exec)
const skilled = await loadCondition(join(fixtures, 'conditions/greeting-style'))
const none = { ...skilled, name: 'none', skills: [], words: 0, instructions: '' }

let failed = false
for (const condition of [none, skilled]) {
  let modelTold: readonly string[] = []
  const { harness, stop } = startStandInGrok((first) => {
    modelTold = skillsTold(first)
    return [
      ...modelTold.map((path) => ({ tool: 'Read', input: { path } })),
      { tool: 'Shell', input: { command: FIX, description: 'Fix greet.sh' } },
      { text: 'greet.sh now greets by name.' },
    ]
  })
  // oxlint-disable-next-line eslint/no-await-in-loop -- the machine's Grok runs one at a time
  const { dir, run, ending } = await runFixture(
    { fixture, condition, harness, tier: 'fast', effort: 'low', runsDir },
    { ...machine, parentEnv: { ...machine.parentEnv, XAI_API_KEY: 'unused' } },
  )
  const { sealed, sealRefusal, visibleSkills, mcpServers, turns, tokens, costUsd } = run.record
  const opened = run.activation.map(({ skill }) => skill)
  failed ||= !ending.ok || modelTold.length !== condition.skills.length
  failed ||= opened.join() !== condition.skills.join() || !sealed
  process.stdout.write(
    toJson({
      condition: condition.name,
      dir,
      ending,
      modelTold,
      opened,
      visibleSkills,
      mcpServers,
      turns,
      tokens,
      costUsd,
      sealed,
      sealRefusal,
    }),
  )
  // oxlint-disable-next-line eslint/no-await-in-loop -- as above
  await stop()
}
process.exitCode = failed ? 1 : 0
