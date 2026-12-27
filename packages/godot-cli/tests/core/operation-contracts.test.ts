import { ownEnv } from '@agent-tools/engine-runtime'
import { expect, it } from 'vitest'
import { z } from 'zod'

import { parseArguments } from '../../src/core/command.ts'
import { operations } from '../../src/core/operations.ts'
import { jobRequest } from '../../src/jobs/start.ts'
import { cliPath, useFixtures, defined } from '../support/fixtures.ts'
import { execute } from '../support/in-process.ts'

const setup = useFixtures()

it('every operation has a strict JSON input schema and unique name', () => {
  expect(operations.size).toBeGreaterThan(0)
  for (const op of operations.values()) {
    const schema = z.toJSONSchema(op.schema, { io: 'input' })
    expect(schema.type).toBe('object')
    expect(schema.additionalProperties).toBe(false)
  }
})
it('CLI handles arrays, booleans and literal passthrough arguments', () => {
  const input = parseArguments(defined(operations.get('scenario run')), [
    'earwig_death',
    'mantis_cloak',
    '--repeat',
    '2',
    '--plan',
    '--',
    '--skip-to',
    'night',
  ])
  expect(input).toEqual({
    names: ['earwig_death', 'mantis_cloak'],
    repeat: 2,
    plan: true,
    forward: ['--skip-to', 'night'],
  })
})
it('a command given without its -- names the stray arguments and where they go', () => {
  expect(() =>
    parseArguments(defined(operations.get('network run')), [
      'godot-cli',
      'engine',
      'run',
      '--',
      '-s',
    ]),
  ).toThrow(/godot-cli engine run\b.*after --/u)
})
it('job start given an unquoted operation says to quote it', () => {
  expect(() =>
    parseArguments(defined(operations.get('job start')), ['scenario', 'run', 'areas', 'entrances']),
  ).toThrow(/run areas entrances.*job start "scenario run" -- /u)
})
it('a positional field given by its flag leaves the positionals to the fields after it', () => {
  const diff = defined(operations.get('image diff'))
  expect(parseArguments(diff, ['--a', 'a.png', 'b.png'])).toEqual({ a: 'a.png', b: 'b.png' })
  expect(parseArguments(diff, ['a.png', 'b.png'])).toEqual({ a: 'a.png', b: 'b.png' })
})
it('--input reads the file even for an operation with a field called input', () => {
  const f = setup({
    'job.json': '{"operation": "scenario run", "input": {"names": ["one"]}}',
  })
  expect(
    parseArguments(defined(operations.get('job start')), ['--input', `${f.ws.root}/job.json`]),
  ).toEqual({ operation: 'scenario run', input: { names: ['one'] } })
})
it("job start's --input file may hold the named operation's own input, checked by its schema", () => {
  const f = setup({ 'own.json': '{"names": ["one"], "repeat": 2}', 'bad.json': '{"nmes": 1}' })
  const start = defined(operations.get('job start'))
  expect(parseArguments(start, ['scenario run', '--input', `${f.ws.root}/own.json`])).toEqual({
    operation: 'scenario run',
    input: { names: ['one'], repeat: 2 },
  })
  const bad = parseArguments(start, ['scenario run', '--input', `${f.ws.root}/bad.json`])
  expect(() =>
    jobRequest('scenario run', z.record(z.string(), z.unknown()).parse(bad['input']), []),
  ).toThrow("scenario run's schema")
  // Inline JSON is not a path: say what --input takes.
  expect(() => parseArguments(start, ['--input', '{"operation": "verify"}'])).toThrow(
    'not the JSON itself',
  )
})
it("job start forwards the operation's own command line after --", () => {
  const start = defined(operations.get('job start'))
  const cli = parseArguments(start, [
    'scenario run',
    '--',
    'burrowing',
    '--repeat',
    '2',
    '--',
    '--skip-to',
    'night',
  ])
  expect(cli).toEqual({
    operation: 'scenario run',
    forward: ['burrowing', '--repeat', '2', '--', '--skip-to', 'night'],
  })
  const parsed = z
    .looseObject({
      operation: z.string(),
      input: z.record(z.string(), z.unknown()),
      forward: z.array(z.string()),
    })
    .parse(start.schema.parse(cli))
  const expected = {
    operation: 'scenario run',
    input: { names: ['burrowing'], repeat: 2, forward: ['--skip-to', 'night'] },
  }
  expect(jobRequest(parsed.operation, parsed.input, parsed.forward)).toEqual(expected)
  // A pasted godot-cli command after -- is refused, written out in job start's one form.
  expect(() =>
    jobRequest(undefined, {}, ['godot-cli', 'scenario', 'run', 'burrowing', '--repeat', '2']),
  ).toThrow('job start "scenario run" -- burrowing --repeat 2')
  // The input object still works alone, and forwarded flags win over it.
  expect(jobRequest('verify', { noGodot: true }, [])).toEqual({
    operation: 'verify',
    input: { noGodot: true },
  })
  expect(() => jobRequest(undefined, {}, ['nothing', 'here'])).toThrow('job start "scenario run"')
  expect(() => jobRequest('job list', {}, [])).toThrow('runs no durable job')
  expect(() => jobRequest('scenario run', {}, ['x', '--wat'])).toThrow('Unknown option')
})
it("an operation's flag given to job start before -- says it goes after --", () => {
  expect(() =>
    parseArguments(defined(operations.get('job start')), [
      'scenario run',
      '--headless-clients',
      '2',
    ]),
  ).toThrow(/--headless-clients.*job start "scenario run" -- /u)
})
it('scenario run plays each name of one argument holding several, split at the spaces', async () => {
  const f = setup({
    'project.godot': '[application]\n',
    'tests/scenarios/drive.gd': 'extends SceneTree\n',
    'tests/scenarios/recipes.json': '{}',
    '.tmp/a.gd': 'extends Node\n',
    '.tmp/b.gd': 'extends Node\n',
  })
  const plan = await execute(
    'scenario run',
    { names: [' .tmp/a.gd  .tmp/b.gd'], plan: true },
    f.ws.root,
  )
  expect(plan.data).toMatchObject([{ name: '.tmp/a.gd' }, { name: '.tmp/b.gd' }])
})
it('CLI preserves repeated arrays, literal negative flags, explicit false and schema help', () => {
  expect(
    parseArguments(defined(operations.get('verify')), [
      '--no-godot',
      '--scenarios',
      'one',
      '--scenarios=two',
    ]),
  ).toEqual({ noGodot: true, scenarios: ['one', 'two'] })
  expect(parseArguments(defined(operations.get('scenario run')), ['one', '--plan=false'])).toEqual({
    names: ['one'],
    plan: false,
  })
  expect(
    parseArguments(defined(operations.get('scenario run')), ['one', '--plan=false', '--plan']),
  ).toEqual({ names: ['one'], plan: true })
  expect(
    parseArguments(defined(operations.get('scenario run')), [
      'one',
      '--godot-args',
      'first',
      '--godotArgs',
      'second',
      '--godot-args',
      'third',
    ]),
  ).toMatchObject({ godotArgs: ['first', 'second', 'third'] })
  expect(() =>
    parseArguments(defined(operations.get('scenario run')), ['one', '--plan=maybe']),
  ).toThrow('true or false')
  expect(
    parseArguments(defined(operations.get('scenario run')), ['one', '--', '--help', '--json']),
  ).toEqual({ names: ['one'], forward: ['--help', '--json'] })
})
it('the CLI runs an operation with --json', async () => {
  const f = setup({ 'note.md': '# Example\n' })
  const child = Bun.spawn([process.execPath, cliPath, 'format', 'note.md', '--check', '--json'], {
    cwd: f.ws.root,
    env: ownEnv(),
    stdout: 'pipe',
    stderr: 'pipe',
  })
  const result = z
    .looseObject({ operation: z.string(), ok: z.boolean() })
    .parse(JSON.parse(await new Response(child.stdout).text()))
  expect(await child.exited).toBe(0)
  expect(result).toMatchObject({ operation: 'format', ok: true })
})
it('invalid operations and arguments return stable error results', async () => {
  const f = setup()
  const invalid = await execute('job wait', { id: 'x', surprising: true }, f.ws.root)
  expect(invalid.ok).toBe(false)
  expect(invalid.error?.code).toBe('INVALID_ARGUMENT')
  const absent = await execute('absent', {}, f.ws.root)
  expect(absent.error?.code).toBe('UNKNOWN_OPERATION')
})
it('CLI JSON errors remain valid JSON with a nonzero exit status', async () => {
  const f = setup()
  const child = Bun.spawn([process.execPath, cliPath, 'scenario', 'run', 'x', '--typo', '--json'], {
    cwd: f.ws.root,
    env: ownEnv(),
    stdout: 'pipe',
    stderr: 'pipe',
  })
  const result = z
    .looseObject({ ok: z.boolean(), error: z.looseObject({ code: z.string() }) })
    .parse(JSON.parse(await new Response(child.stdout).text()))
  expect(await child.exited).not.toBe(0)
  expect(result.ok).toBe(false)
  expect(result.error.code).toBe('INVALID_ARGUMENT')
})
