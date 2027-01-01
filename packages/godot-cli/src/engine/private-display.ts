import { spawn, type ChildProcess } from 'node:child_process'
import { once } from 'node:events'
import { basename } from 'node:path'

import { ToolError, gpuDriverProblem, stopGroup } from '@agent-tools/engine-runtime'

import { godotArgs } from '../core/godot-args.ts'
import type { Display, DisplayServer } from './display-server.ts'
import { embeddedArgs } from './mac-embedded.ts'
import { vulkanDriver, type Environment, type Render } from './visuals.ts'
import { swayServer } from './wayland-display.ts'
import { xvfbServer } from './xvfb.ts'

/** How much of a display server's stderr a failed start keeps: its end, where the cause is. */
const stderrLimit = 2000

/**
 * Reads a server's stderr for as long as it runs, so a full pipe never blocks it.
 * @param child - The server.
 * @returns Gives the end of what it has written so far.
 */
function stderrTail(child: ChildProcess): () => string {
  let tail = ''
  child.stderr?.setEncoding('utf8').on('data', (text: string) => {
    tail = (tail + text).slice(-stderrLimit)
  })
  return () => tail.trim()
}

/**
 * The line a display server prints once it is ready; fails if it exits, or can't start, first.
 * @param child - The child.
 * @param name - The name.
 * @param stderr - Gives its stderr, which the failure carries.
 * @returns The line a display server prints once it is ready.
 */
function readyLine(child: ChildProcess, name: string, stderr: () => string): Promise<string> {
  return new Promise<string>((resolve, reject) => {
    const fail = (code: string, problem: string) => {
      clearTimeout(timer)
      const said = stderr()
      reject(new ToolError(code, said === '' ? problem : `${problem} Its stderr: ${said}`))
    }
    const timer = setTimeout(() => {
      fail('DISPLAY_TIMEOUT', `${name} did not provide a display.`)
    }, 10000)
    child.stdout?.once('data', (data: Buffer) => {
      clearTimeout(timer)
      resolve(data.toString().trim().replace(/\n.*/su, ''))
    })
    child.once('error', (error) => {
      fail('DISPLAY_UNAVAILABLE', String(error))
    })
    // Not exit, which can come before the last of its stderr
    child.once('close', () => {
      fail('DISPLAY_UNAVAILABLE', `${name} exited before becoming ready.`)
    })
  })
}

/**
 * Kills the server's process group and waits for the server to end.
 * @param child - The child.
 */
async function stopServer(child: ChildProcess): Promise<void> {
  const ended = child.exitCode !== null || child.signalCode !== null || child.pid === undefined
  const exited = ended ? Promise.resolve() : once(child, 'exit')
  stopGroup(child, 'SIGKILL')
  await exited
}

/** Where a drawn run draws: its render, and for software or gpu, the display server it asks for. */
export type DisplayOptions = Readonly<{
  render: Render
  /** X11 unless given. */
  display?: Display | undefined
  env: Environment
  signal: AbortSignal
}>

/**
 * The Vulkan driver a render draws with on a private display, checked before any server starts.
 * @param render - The render.
 * @param env - The environment it runs under.
 * @returns The driver's ICD JSON.
 * @throws ToolError RENDERER_UNAVAILABLE without one, or when the GPU's driver can't draw.
 */
export function workingDriver(render: Exclude<Render, 'headless'>, env: Environment): string {
  const driver = vulkanDriver(render, env)
  if (render !== 'gpu' || !/nvidia/iu.test(basename(driver))) return driver
  const problem = gpuDriverProblem()
  if (problem !== undefined) throw new ToolError('RENDERER_UNAVAILABLE', problem)
  return driver
}

/**
 * The Godot arguments that draw a run where withDisplay has it draw: none for a headless one, no
 * window on macOS, and Wayland's driver on its display, as Godot tries X11 first unless told.
 * @param args - The run's own Godot arguments, which say whether it is headless.
 * @param version - The version of the Godot that runs them, needed only on macOS (embeddedVersion).
 * @param display - The display it asks for: X11 unless given.
 * @returns The arguments to put before the run's own.
 */
export function displayArgs(
  args: readonly string[],
  version: string | undefined,
  display?: Display,
): readonly string[] {
  if (godotArgs(args).headless) return []
  if (process.platform === 'darwin') return embeddedArgs(version)
  return display === 'wayland' ? ['--display-driver', 'wayland'] : []
}

/**
 * The environment of a run drawn on macOS, which has no private display: Godot draws with the GPU
 * and no window (displayArgs). DISPLAY, which Godot ignores there, stands for one, so render run can
 * mark it as the display it provides.
 * @param options - The display's options.
 * @returns The run's environment.
 * @throws ToolError RENDERER_UNAVAILABLE for a software render, DISPLAY_UNAVAILABLE for Wayland.
 */
function macDisplay(options: DisplayOptions): Environment {
  const { render, display, env } = options
  if (render === 'software')
    throw new ToolError(
      'RENDERER_UNAVAILABLE',
      'macOS has no software Vulkan driver: draw with render gpu.',
    )
  if (display === 'wayland')
    throw new ToolError('DISPLAY_UNAVAILABLE', 'macOS has no Wayland: leave display unset.')
  return { ...env, DISPLAY: 'macos' }
}

/** A display server that is ready: the variables that draw on it, and what stops it. */
type RunningServer = Readonly<{ client: Environment; stop: () => Promise<void> }>

/**
 * Starts a display server, or the one it names next when it exits first. An abort while it starts
 * stops it; once the display is up, the action's own run stops its process, and the display outlives
 * it, so a copy stopped never first loses it.
 * @param server - The server.
 * @param signal - Aborts the start.
 * @returns The running server.
 */
async function startServer(server: DisplayServer, signal: AbortSignal): Promise<RunningServer> {
  let child: ChildProcess | undefined
  let stderr: (() => string) | undefined
  const stop = async () => {
    try {
      if (child !== undefined) await stopServer(child)
    } finally {
      server.close?.()
    }
  }
  const abort = () => {
    if (child !== undefined) stopGroup(child)
  }
  signal.addEventListener('abort', abort, { once: true })
  try {
    const [program, ...args] = server.command
    child = spawn(program, args, {
      env: server.env,
      detached: true,
      stdio: ['ignore', 'pipe', 'pipe'],
    })
    if (child.pid !== undefined) server.started?.(child.pid)
    stderr = stderrTail(child)
    return { client: server.client(await readyLine(child, server.name, stderr)), stop }
  } catch (error) {
    await stop()
    const next = signal.aborted ? undefined : server.next?.(stderr?.() ?? '')
    if (next === undefined) throw error
    return await startServer(next, signal)
  } finally {
    signal.removeEventListener('abort', abort)
  }
}

/**
 * Runs `action` headless in `env` as it is, or for software or gpu on a private display started for
 * it (an Xvfb, or a headless sway for display wayland) with the render's Vulkan driver pinned, then
 * stops the display and removes what it ran in. On macOS, gpu draws in no window (displayArgs).
 * @param options - Its options.
 * @param action - The action.
 * @returns The t.
 */
export async function withDisplay<T>(
  options: DisplayOptions,
  action: (env: Environment) => Promise<T>,
): Promise<T> {
  const { render, env, signal } = options
  if (render === 'headless') return action(env)
  if (process.platform === 'darwin') return action(macDisplay(options))
  const driver = workingDriver(render, env)
  const server: DisplayServer =
    options.display === 'wayland' ? swayServer(render, env) : xvfbServer(env)
  const running = await startServer(server, signal)
  try {
    return await action({
      ...env,
      ...running.client,
      VK_DRIVER_FILES: driver,
      VK_ICD_FILENAMES: driver,
    })
  } finally {
    await running.stop()
  }
}
