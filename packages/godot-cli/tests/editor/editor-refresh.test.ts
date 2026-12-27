// What reaches an open editor through its MCP server: a refresh, the scripts written to it, and the
// dev shell the server starts in.
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { ownEnv } from '@agent-tools/engine-runtime'
import { afterEach, expect, it } from 'vitest'
import { z } from 'zod'

import { editorProject } from '../support/editor-project.ts'
import { cli, humanEditor, recordedCalls } from '../support/fakes.ts'

const cleanup: (() => void)[] = []
afterEach(() => {
  for (const close of cleanup.splice(0).toReversed()) close()
})

const project = (files: Readonly<Record<string, string>> = {}) =>
  editorProject((close) => {
    cleanup.push(close)
  }, files)

/**
 * The file or files a recorded call was for.
 * @param args - The arguments.
 * @returns The file or files a recorded call was for.
 */
function callTarget(args: Readonly<Record<string, unknown>>): string {
  const target = z
    .union([z.string(), z.array(z.string())])
    .parse(args['file_path'] ?? args['file_paths'] ?? '')
  return String(target)
}

it('editor refresh rescans the changed paths, then waits for every imported class_name', async () => {
  const { root, f } = project({
    'game/a.gd': 'class_name Alpha\nextends Node\n',
    'tests/.gdignore': '',
    'tests/t.gd': 'class_name Hidden\nextends Node\n',
  })
  await humanEditor(f, root)
  const result = cli(
    root,
    ['editor', 'refresh', 'game/a.gd', '--class-wait', '5'],
    f.env({ FAKE_CLASSES: 'Alpha=game/a.gd' }),
  )
  expect(result.error).toBeNull()
  expect(result.data).toMatchObject({ classes: 1, paths: ['game/a.gd'] })
  const calls = recordedCalls(f).filter((c) => c.name !== 'discover_tools')
  expect(calls).toEqual([
    { name: 'extensions_refresh', args: {} },
    { name: 'editor_refresh', args: { file_paths: ['res://game/a.gd'] } },
    { name: 'editor_wait_for_idle', args: { timeout_ms: 30000 } },
  ])
  // Each server start logs its timed steps and the server's own stderr.
  const log = readFileSync(join(root, '.tmp/logs/mcp.log'), 'utf8')
  for (const step of ['starting', 'dev shell not needed', 'server started', 'fake server ready'])
    expect(log).toContain(step)
})

it('editor refresh names each class the cache still lacks after its wait', async () => {
  const { root, f } = project({ 'game/a.gd': 'class_name Alpha\nextends Node\n' })
  await humanEditor(f, root)
  const result = cli(root, ['editor', 'refresh', '--class-wait', '1'], f.env({ FAKE_CLASSES: '' }))
  expect(result.error?.code).toBe('CLASS_CACHE_INCOMPLETE')
  expect(result.error?.details).toMatchObject({ stale: ['Alpha'] })
  expect(recordedCalls(f).find((c) => c.name === 'editor_refresh')?.args).toEqual({})
})

it('editor refresh without an open editor says to import instead', () => {
  const { root, f } = project()
  expect(cli(root, ['editor', 'refresh'], f.env()).error?.code).toBe('EDITOR_NOT_RUNNING')
})

it('script-write pushes several scripts one at a time, a new class_name first', async () => {
  const { root, f } = project({
    'game/old.gd': 'extends Node\n',
    '.tmp/stage/old.gd': 'extends Node2D\n',
    '.tmp/stage/new.gd': 'class_name Fresh\nextends Node\n',
  })
  await humanEditor(f, root)
  const args = ['.tmp/stage/old.gd', 'game/old.gd', '.tmp/stage/new.gd', 'res://game/new.gd']
  const result = cli(root, ['mcp', 'script-write', ...args], f.env())
  expect(result.error).toBeNull()
  const calls = recordedCalls(f)
    .filter((c) => c.name !== 'discover_tools')
    .map((c) => `${c.name} ${callTarget(c.args)}`)
  const each = (path: string) => [
    `script_write ${path}`,
    `editor_refresh ${path}`,
    'editor_wait_for_idle ',
    `script_check ${path}`,
  ]
  expect(calls).toEqual([...each('res://game/new.gd'), ...each('res://game/old.gd')])
})

it('script-write stops at the first call that fails, before writing the next script', async () => {
  const { root, f } = project({ '.tmp/a.gd': 'extends Node\n', '.tmp/b.gd': 'extends Node\n' })
  await humanEditor(f, root)
  const result = cli(
    root,
    ['mcp', 'script-write', '.tmp/a.gd', 'game/a.gd', '.tmp/b.gd', 'game/b.gd'],
    f.env({ FAKE_FAIL: 'script_check' }),
  )
  expect(result.error?.code).toBe('MCP_TOOL_FAILED')
  expect(recordedCalls(f).filter((c) => c.name === 'script_write')).toHaveLength(1)
  expect(cli(root, ['mcp', 'script-write', '.tmp/a.gd'], f.env()).error?.code).toBe(
    'INVALID_ARGUMENT',
  )
})

it('the Godot server gives up on an offline dev shell after its cap and enters it online', async () => {
  const { root, f } = project()
  // The profile asks for Nix; the fake one hangs offline and answers online.
  writeFileSync(
    join(root, 'godot-cli.json'),
    JSON.stringify({ version: 1, devShell: 'nix', editor: { mainCheckoutOnly: true } }),
  )
  await humanEditor(f, root)
  // The cap is 10 s; a second keeps the test short.
  const env = f.env({ PATH: `${f.bin}:${ownEnv()['PATH']}`, GODOT_CLI_OFFLINE_SHELL_MS: '1000' })
  const calls = join(f.dir, 'calls.json')
  writeFileSync(calls, JSON.stringify({ calls: [{ name: 'editor_get_console' }] }))
  expect(cli(root, ['mcp', 'call', '--input', calls], env).error).toBeNull()
  const log = readFileSync(join(root, '.tmp/logs/mcp.log'), 'utf8')
  expect(log).toContain('dev shell not ready offline (took over 1 s); entering it online')
  expect(log).toContain('dev shell ready online')
  expect(recordedCalls(f).map((c) => c.name)).toContain('editor_get_console')
})
