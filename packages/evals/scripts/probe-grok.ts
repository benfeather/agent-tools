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

import { z } from 'zod'

import type { Harness } from '../src/harness.ts'
import { grok } from '../src/harnesses/grok.ts'
import { loadCondition } from '../src/load-condition.ts'
import { loadFixture } from '../src/load-fixture.ts'
import { machine } from '../src/machine.ts'
import { runFixture } from '../src/run-fixture.ts'
import { toJson } from '../src/run-record.ts'

/** A tool the stand-in calls, or what it says. */
type Reply = { readonly tool: string; readonly input: object } | { readonly text: string }

/** What the probe reads of a model request. */
const MODEL_REQUEST = z.object({
  messages: z.array(z.unknown()),
  tools: z.array(z.unknown()).default([]),
})

const FIX = "sed -i 's/world/${1:-world}/' greet.sh"

const SKILL_PATH = /<agent_skill fullPath=\\?"([^"\\]+)/gu

/**
 * Lists the skill files a request tells the model of.
 *
 * @param request - The request.
 * @returns Their paths.
 */
function skillsTold(request: z.infer<typeof MODEL_REQUEST>): string[] {
  return Array.from(JSON.stringify(request.messages).matchAll(SKILL_PATH), ([, path]) => path ?? '')
}

/**
 * Formats a reply as a chat completion's server-sent events.
 *
 * @param reply - The reply.
 * @param id - The tool call's id.
 * @returns The response.
 */
function streamed(reply: Reply, id: string): Response {
  const called = 'tool' in reply
  const delta = called
    ? {
        tool_calls: [
          {
            index: 0,
            id,
            type: 'function',
            function: { name: reply.tool, arguments: JSON.stringify(reply.input) },
          },
        ],
      }
    : { content: reply.text }
  const usage = {
    prompt_tokens: 1000,
    completion_tokens: 20,
    total_tokens: 1020,
    prompt_tokens_details: { cached_tokens: 600 },
  }
  const base = { id: 'reply', object: 'chat.completion.chunk', created: 0, model: 'stand-in' }
  const events = [
    {
      ...base,
      choices: [{ index: 0, delta: { role: 'assistant', ...delta }, finish_reason: null }],
    },
    {
      ...base,
      choices: [{ index: 0, delta: {}, finish_reason: called ? 'tool_calls' : 'stop' }],
      usage,
    },
  ]
  const body = [...events.map((event) => JSON.stringify(event)), '[DONE]']
  return new Response(body.map((event) => `data: ${event}\n\n`).join(''), {
    headers: { 'Content-Type': 'text/event-stream' },
  })
}

const [runsDir] = process.argv.slice(2)
if (runsDir === undefined) throw new Error('usage: bun scripts/probe-grok.ts <runs-dir>')

const told: string[][] = []
let agentCalls = 0
const server = Bun.serve({
  hostname: '127.0.0.1',
  port: 0,
  async fetch(incoming) {
    if (incoming.method !== 'POST') return Response.json({ object: 'list', data: [] })
    const request = MODEL_REQUEST.parse(await incoming.json())
    // A session's title is asked for with one tool, an agent's turn with many
    if (request.tools.length < 2) return streamed({ text: 'Greeting' }, 'title')
    const skills = skillsTold(request)
    if (agentCalls === 0) told.push(skills)
    const replies: Reply[] = [
      ...skills.map((path) => ({ tool: 'Read', input: { path } })),
      { tool: 'Shell', input: { command: FIX, description: 'Fix greet.sh' } },
      { text: 'greet.sh now greets by name.' },
    ]
    const reply = replies[agentCalls] ?? { text: 'Done.' }
    agentCalls += 1
    return streamed(reply, `call_${agentCalls}`)
  },
})

const STAND_IN = `
[model.stand-in]
model = "stand-in"
base_url = "${server.url.origin}/v1"
api_key = "unused"
api_backend = "chat_completions"
`
const harness: Harness = {
  ...grok,
  models: { fast: 'stand-in', standard: 'stand-in', deep: 'stand-in' },
  home: {
    ...grok.home,
    files: Object.fromEntries(
      Object.entries(grok.home.files).map(([path, text]) => [path, text + STAND_IN]),
    ),
  },
}

const fixtures = join(import.meta.dirname, '../fixtures')
const fixture = await loadFixture(join(fixtures, 'tasks/synthetic-greet'), machine.exec)
const skilled = await loadCondition(join(fixtures, 'conditions/greeting-style'))
const none = { ...skilled, name: 'none', skills: [], words: 0, instructions: '' }

let failed = false
for (const condition of [none, skilled]) {
  agentCalls = 0
  // oxlint-disable-next-line eslint/no-await-in-loop -- the stand-in serves one run at a time
  const { dir, run, ending } = await runFixture(
    { fixture, condition, harness, tier: 'fast', effort: 'low', runsDir },
    { ...machine, parentEnv: { ...machine.parentEnv, XAI_API_KEY: 'unused' } },
  )
  const { sealed, sealRefusal, visibleSkills, mcpServers, turns, tokens, costUsd } = run.record
  const modelTold = told.at(-1) ?? []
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
}
await server.stop(true)
process.exitCode = failed ? 1 : 0
