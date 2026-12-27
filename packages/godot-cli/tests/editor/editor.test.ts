import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs'
import { join } from 'node:path'

import { alive, ownEnv } from '@agent-tools/engine-runtime'
import { afterEach, expect, it, vi } from 'vitest'
import { z } from 'zod'

import { editorProject, editorRegistry, editorWorktree } from '../support/editor-project.ts'
import { cli, type Fakes, humanEditor, recordedCalls, recordedServers } from '../support/fakes.ts'
import { defined, scratch, likeLinux, testLimitMs, unhurriedS } from '../support/fixtures.ts'
import { inProcess } from '../support/in-process.ts'

// A test that runs as on Linux (likeLinux) still finds its editors among this machine's processes
vi.mock('../../src/core/process-table.ts', async (load) => {
  const { machineProcesses } = await import('../support/machine-processes.ts')
  return machineProcesses(load)
})

const cleanup: (() => void)[] = []
afterEach(() => {
  for (const close of cleanup.splice(0).toReversed()) close()
})

const project = (files: Readonly<Record<string, string>> = {}) =>
  editorProject((close) => {
    cleanup.push(close)
  }, files)

function godotLog(f: Readonly<Fakes>): string[] {
  return existsSync(f.godotLog) ? readFileSync(f.godotLog, 'utf8').trim().split('\n') : []
}

it('start returns once the editor has registered and answered a call; a second start leaves it be', () => {
  const { root, f } = project()
  const result = cli(root, ['editor', 'start', '--timeout', String(unhurriedS)], f.env())
  expect(result.error).toBeNull()
  const data = z
    .looseObject({ registry: z.looseObject({ pid: z.number() }), answered: z.number() })
    .parse(result.data)
  expect(alive(data.registry.pid)).toBe(true)
  expect(data.answered).toBe(1)
  expect(recordedCalls(f).map((c) => c.name)).toContain('editor_get_console')
  const again = cli(root, ['editor', 'start'], f.env())
  expect(again.data).toMatchObject({ running: true, pids: [data.registry.pid] })
})

it('a profile that keeps the editor to the main checkout refuses a worktree its editor', () => {
  const { root, f } = project()
  const wt = join(root, '.tmp/wt')
  Bun.spawnSync(['git', 'worktree', 'add', '-q', '-b', 'side', wt], { cwd: root })
  expect(cli(wt, ['editor', 'restart'], f.env()).error?.code).toBe('EDITOR_MAIN_CHECKOUT_ONLY')
  expect(cli(wt, ['editor', 'start'], f.env()).error?.code).toBe('EDITOR_MAIN_CHECKOUT_ONLY')
})

const worktree = (root: string, name: string) =>
  editorWorktree(root, name, (close) => {
    cleanup.push(close)
  })

// What editor start gives: its process, ports and display, and the registry entry it waited for.
const startedEditor = z.looseObject({
  started: z.looseObject({
    pid: z.number(),
    ports: z.looseObject({ debug: z.number(), dap: z.number(), lsp: z.number() }),
    display: z.string(),
  }),
  registry: z.looseObject({ pid: z.number() }),
})

likeLinux(
  "a worktree's editor opens on a private display with ports of its own, and stop closes both",
  async () => {
    const { root, f } = project()
    const wt = worktree(root, 'side')
    // The main checkout's script doc cache, which the worktree's first editor starts from.
    mkdirSync(join(root, '.godot/editor'), { recursive: true })
    writeFileSync(join(root, '.godot/editor/editor_script_doc_cache.res'), 'docs')
    // In this process, so coverage sees the display and port code.
    const result = await inProcess(
      wt,
      'editor start',
      { timeout: unhurriedS },
      f.env({ DISPLAY: ':human' }),
    )
    expect(result.error).toBeNull()
    expect(readFileSync(join(wt, '.godot/editor/editor_script_doc_cache.res'), 'utf8')).toBe('docs')
    const { started, registry } = startedEditor.parse(result.data)
    // Never the human's display: the private Xvfb's, drawn with software Vulkan, as x11.
    expect(started.display).toMatch(/^:\d+$/u)
    expect(started.display).not.toBe(':human')
    expect(godotLog(f)).toContain(`editor ${registry.pid} ${started.display}`)
    const args = defined(godotLog(f).find((line) => line.startsWith(`args ${registry.pid} `)))
    expect(args).toContain('--display-driver x11')
    expect(args).toContain(`--debug-server tcp://127.0.0.1:${started.ports.debug}`)
    expect(args).toContain(`--dap-port ${started.ports.dap} --lsp-port ${started.ports.lsp}`)
    expect(started.ports.debug).toBeGreaterThanOrEqual(6600)
    // A restart reopens it on the same private display.
    const restarted = await inProcess(
      wt,
      'editor restart',
      { timeout: unhurriedS, grace: 5 },
      f.env(),
    )
    expect(restarted.error).toBeNull()
    const again = startedEditor.parse(restarted.data)
    expect(again.started.display).toBe(started.display)
    const stopped = await inProcess(wt, 'editor stop', { grace: 5 }, f.env())
    expect(stopped.error).toBeNull()
    expect(stopped.data).toMatchObject({
      closed: [{ pid: again.registry.pid, forced: false }],
      display: { stopped: true, name: 'editor-display' },
    })
    expect(alive(again.registry.pid)).toBe(false)
    // Asked to quit, so it saves its caches, rather than signalled.
    expect(recordedCalls(f)).toContainEqual({
      name: 'execute_code',
      args: { code: 'get_tree().quit()', channel: 'editor' },
    })
    expect(cli(wt, ['editor', 'status'], f.env()).data).toMatchObject({ pids: [], registry: [] })
  },
  testLimitMs,
)

/**
 * PATH without `tool` and with every other command kept: each folder holding it (on Ubuntu,
 * /usr/bin, with git and sh beside it) gives way to a folder in `into` of links to its other entries.
 * @param tool - The tool.
 * @param into - Where it goes.
 * @returns The text.
 */
function pathWithout(tool: string, into: string): string {
  return defined(ownEnv()['PATH'])
    .split(':')
    .map((dir, index) => {
      if (!existsSync(join(dir, tool))) return dir
      const links = join(into, String(index))
      mkdirSync(links)
      for (const entry of readdirSync(dir))
        if (entry !== tool) symlinkSync(join(dir, entry), join(links, entry))
      return links
    })
    .join(':')
}

likeLinux(
  "a worktree's editor without Xvfb on PATH fails saying where Xvfb comes from",
  async () => {
    const { root, f } = project()
    const wt = worktree(root, 'side')
    const result = await inProcess(
      wt,
      'editor start',
      { timeout: unhurriedS },
      f.env({ PATH: pathWithout('Xvfb', mkdtempSync(join(scratch, 'path-'))) }),
    )
    expect(result.error).toMatchObject({
      code: 'DISPLAY_UNAVAILABLE',
      message: expect.stringMatching(/Xvfb is not on PATH.*install/u),
    })
    expect(godotLog(f)).toEqual([])
  },
)

it("two worktrees' editors run at once, and each worktree's calls reach only its own", () => {
  const { root, f } = project()
  const [a, b] = [worktree(root, 'a'), worktree(root, 'b')]
  // Room for both editors' drawn claims on any machine.
  const env = f.env({ ENGINE_RUNTIME_MEMORY_BUDGET_GB: '64' })
  const startA = startedEditor.parse(
    cli(a, ['editor', 'start', '--timeout', String(unhurriedS)], env).data,
  )
  const startB = startedEditor.parse(
    cli(b, ['editor', 'start', '--timeout', String(unhurriedS)], env).data,
  )
  expect(startA.registry.pid).not.toBe(startB.registry.pid)
  // Each on a private display of its own, but on macOS, which has none, both headless
  const displays = new Set([startA.started.display, startB.started.display])
  expect([...displays]).toHaveLength(process.platform === 'linux' ? 2 : 1)
  expect(startA.started.ports.debug).not.toBe(startB.started.ports.debug)
  for (const wt of [a, b]) {
    const registry = editorRegistry(wt)
    expect(realpathSync(registry)).toBe(
      realpathSync(join(defined(f.env()['XDG_DATA_HOME']), 'godot-mcp-toolkit')),
    )
  }
  for (const [wt, other] of [
    [a, startB],
    [b, startA],
  ] as const) {
    const status = z
      .looseObject({ pids: z.array(z.number()) })
      .parse(cli(wt, ['editor', 'status'], f.env()).data)
    expect(status.pids).not.toContain(other.registry.pid)
  }
  const calls = join(f.dir, 'calls.json')
  writeFileSync(
    calls,
    JSON.stringify({
      calls: [{ name: 'script_check', arguments: { file_path: 'res://main.gd' } }],
    }),
  )
  expect(cli(a, ['mcp', 'call', '--input', calls], f.env()).error).toBeNull()
  expect(cli(b, ['mcp', 'call', '--input', calls], f.env()).error).toBeNull()
  const checks = recordedServers(f).filter((c) => c.name === 'script_check')
  expect(checks.map((c) => c.project)).toEqual([a, b])
  // Each server's LSP tools reach its own editor's --lsp-port, not the setting's 6005.
  expect(checks.map((c) => c.lsp)).toEqual([
    String(startA.started.ports.lsp),
    String(startB.started.ports.lsp),
  ])
})

it("editor stop leaves the main checkout's editor to its owner unless told", async () => {
  const { root, f } = project()
  const human = await humanEditor(f, root)
  expect(cli(root, ['editor', 'stop'], f.env()).error?.code).toBe('EDITOR_MAIN_CHECKOUT')
  expect(alive(human)).toBe(true)
  const stopped = cli(root, ['editor', 'stop', '--main', '--grace', '5'], f.env())
  expect(stopped.data).toMatchObject({ closed: [{ pid: human, forced: false }] })
})
