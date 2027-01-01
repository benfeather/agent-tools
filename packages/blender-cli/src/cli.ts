#!/usr/bin/env bun
// blender-cli: headless Blender under the machine's engine controls. Every run takes a slot of the
// repository's engine pool (the one godot-cli's runs take) and a memory limit; one that draws on the
// GPU takes the machine's GPU lease first. --json prints godot-cli's result shape.

import {
  inCommitHook,
  runCancellation,
  type Result,
  type Workspace,
} from '@agent-tools/engine-runtime'

import { parseArguments, type Command, type Invocation } from './args.ts'
import { checkout } from './checkout.ts'
import { doctor } from './doctor.ts'
import { asResult, blenderRun, failureResult, runLog, runRequest, type Session } from './execute.ts'
import { dispatchGui, type GuiCommand } from './gui-command.ts'
import { defaultGuiTimeoutS } from './gui.ts'
import { helpText } from './help.ts'
import { jobStatus, startJob, stopJob, waitJob } from './jobs.ts'
import { renderResult } from './output.ts'

type JobCommand = Extract<Command, { kind: `job ${string}` }>

const isJob = (command: Command): command is JobCommand => command.kind.startsWith('job ')
const isGui = (command: Command): command is GuiCommand =>
  command.kind === 'gui' || command.kind.startsWith('gui ')

/**
 * A `job` command's data, run in `ws`.
 * @param inv - The command line, for its options.
 * @param command - The job command.
 * @param session - The caller's folder, environment and Blender.
 * @param ws - The checkout the job belongs to.
 * @returns The command's data.
 */
function dispatchJob(
  inv: Readonly<Invocation>,
  command: JobCommand,
  session: Readonly<Session>,
  ws: Workspace,
): Promise<unknown> {
  if (command.kind === 'job start')
    return startJob(session, ws, { argv: command.argv, cwd: session.cwd, timeoutS: inv.timeoutS })
  if (command.kind === 'job wait') return waitJob(session, ws, command.id, command.timeoutS)
  if (command.kind === 'job status') return Promise.resolve(jobStatus(ws, command.id))
  return stopJob(ws, command.id)
}

/**
 * The command's data, run in the checkout around the caller's folder.
 * @param inv - The command line.
 * @param session - The caller's folder, environment and Blender.
 * @returns The command's data.
 */
function dispatch(inv: Readonly<Invocation>, session: Readonly<Session>): Promise<unknown> {
  const command = inv.command
  if (command.kind === 'help') return Promise.resolve(helpText(command.topic))
  const ws = checkout(session.cwd)
  if (isJob(command)) return dispatchJob(inv, command, session, ws)
  if (isGui(command)) return dispatchGui(command, inv.timeoutS ?? defaultGuiTimeoutS, session, ws)
  if (command.kind === 'doctor') return doctor(session, ws, command.port)
  const request = runRequest(command, session.cwd, inv.timeoutS)
  return blenderRun(session, ws, request, runLog(ws, request.operation))
}

/**
 * Prints `result`: one line of JSON with --json, else as text, each part ending in a newline.
 * @param result - The command's result.
 * @param json - Whether --json asked for JSON.
 */
function print(result: Readonly<Result>, json: boolean): void {
  if (json) {
    process.stdout.write(`${JSON.stringify(result)}\n`)
    return
  }
  const text = renderResult(result)
  if (text.stdout !== '')
    process.stdout.write(text.stdout.endsWith('\n') ? text.stdout : `${text.stdout}\n`)
  if (text.stderr !== '') process.stderr.write(`${text.stderr}\n`)
}

/**
 * Runs the command line `argv` and prints its result; returns the exit code.
 * @param argv - The words after the program.
 * @param session - The caller's folder, environment and Blender.
 * @returns The process's exit code: 0 when the command succeeded.
 */
export async function main(argv: readonly string[], session: Readonly<Session>): Promise<number> {
  // A command line that doesn't parse still answers in JSON when --json comes first.
  let json = argv[0] === '--json'
  let result: Result
  try {
    const inv = parseArguments(argv)
    json = inv.json
    const name = inv.command.kind === 'check' ? inv.command.name : inv.command.kind
    result = await asResult(name, null, () => dispatch(inv, session), session.signal)
  } catch (error) {
    result = failureResult('blender-cli', null, error, false)
  }
  print(result, json)
  return result.ok ? 0 : 1
}

if (import.meta.main) {
  const cancellation = runCancellation(inCommitHook())
  process.exitCode = await main(process.argv.slice(2), {
    cwd: process.cwd(),
    env: process.env,
    signal: cancellation.signal,
  })
  cancellation.stop()
}
