// doctor names the commands that install each binary godot-cli can't find, for the OS it runs on.
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'

import { ToolError, ownEnv } from '@agent-tools/engine-runtime'
import { afterEach, describe, expect, it } from 'vitest'
import { z } from 'zod'

import type { Context } from '../../src/core/operations.ts'
import { doctor } from '../../src/setup/doctor.ts'
import { installCommands } from '../../src/setup/install.ts'
import { fakeEngine } from '../support/fake-engine.ts'
import { fixture } from '../support/fixtures.ts'

const cleanup: (() => void)[] = []
afterEach(() => {
  for (const close of cleanup.splice(0).toReversed()) close()
})

/** Each binary doctor looks for that godot-cli needs, as doctor's capabilities name it. */
const binaries = ['godot', 'ffmpeg', 'magick', 'gdformat', 'gdlint', 'Xvfb', 'sway'] as const

/** A capability doctor reports: whether it is there, and the commands that install it if not. */
const capability = z
  .object({ available: z.boolean(), install: z.array(z.string()).optional() })
  .loose()

/** Doctor's report, as far as these tests read it. */
const report = z.object({ capabilities: z.record(z.string(), capability) }).loose()

/**
 * A checkout with no dev shell, and a context whose PATH holds only `bin`.
 * @param env - What it sets over that environment.
 * @returns The context.
 */
function checkout(env: Readonly<Record<string, string>> = {}): { ctx: Context } {
  const f = fixture({ 'godot-cli.json': JSON.stringify({ version: 1, devShell: 'none' }) })
  cleanup.push(f.close)
  const bin = join(f.ws.root, '.tmp/bin')
  mkdirSync(bin, { recursive: true })
  const ctx: Context = {
    ws: f.ws,
    env: { HOME: ownEnv()['HOME'], PATH: bin, GODOT: fakeEngine(f.ws.root), ...env },
    signal: new AbortController().signal,
  }
  return { ctx }
}

/**
 * Whether `message` names each of `commands` in backticks.
 * @param message - The message.
 * @param commands - The commands it should name.
 */
function namesEach(message: string, commands: readonly string[]): void {
  for (const command of commands) expect(message).toContain(`\`${command}\``)
}

// macOS draws on its own display, so doctor reports no X or Wayland server's install there.
describe.each(['darwin', 'linux'] as const)('on %s', (platform) => {
  it('doctor, with Godot missing, fails GODOT_NOT_FOUND naming the commands that install it', async () => {
    const { ctx } = checkout({ GODOT: '/nonexistent/godot' })
    const error: unknown = await doctor(ctx, platform).catch((thrown: unknown) => thrown)
    expect(error).toBeInstanceOf(ToolError)
    if (!(error instanceof ToolError)) return
    expect(error.code).toBe('GODOT_NOT_FOUND')
    const godot = report.parse(error.details).capabilities['godot']
    expect(godot?.install).toEqual(installCommands('godot', platform))
    namesEach(error.message, installCommands('godot', platform))
  })

  it('doctor, with the other binaries missing, reports each with its install commands and passes', async () => {
    const { ctx } = checkout()
    const { capabilities } = report.parse(await doctor(ctx, platform))
    for (const name of binaries.filter((binary) => binary !== 'godot')) {
      const install = installCommands(name, platform)
      expect(capabilities[name]).toEqual({
        available: false,
        ...(install.length > 0 ? { install } : {}),
        ...(name.startsWith('gd') ? { from: 'PATH' } : {}),
      })
    }
  })
})
