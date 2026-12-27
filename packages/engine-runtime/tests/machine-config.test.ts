import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'

import { afterEach, expect, it } from 'vitest'

import { machineLimits } from '../src/machine-config.ts'

const made: string[] = []
afterEach(() => {
  for (const dir of made.splice(0)) rmSync(dir, { recursive: true, force: true })
})

/**
 * A config file in a scratch folder of its own, holding `text`.
 * @param text - The file's contents.
 * @returns The file.
 */
function config(text: string): string {
  const dir = mkdtempSync(join(tmpdir(), 'machine-config-'))
  made.push(dir)
  const file = join(dir, 'engine-runtime', 'config.json')
  mkdirSync(dirname(file), { recursive: true })
  writeFileSync(file, text)
  return file
}

const missing = join(tmpdir(), 'no-such-folder', 'config.json')

it('a blank variable sets no limit', () => {
  expect(
    machineLimits({ ENGINE_RUNTIME_SLOTS: '', ENGINE_RUNTIME_GPU_SLOTS: ' ' }, missing),
  ).toEqual({})
})

it('a variable overrides the file, and leaves the limits it does not set to the file', () => {
  const file = config('{ "slots": 3, "gpuSlots": 4, "memoryBudgetGB": 0 }')
  const env = { ENGINE_RUNTIME_SLOTS: '6' }
  expect(machineLimits(env, file)).toEqual({
    slots: { value: 6, source: 'ENGINE_RUNTIME_SLOTS' },
    gpuSlots: { value: 4, source: `gpuSlots in ${file}` },
    memoryBudgetGB: { value: 0, source: `memoryBudgetGB in ${file}` },
  })
})

it.each([
  ['slots', '0'],
  ['slots', '2.5'],
  ['memoryBudgetGB', '-1'],
  ['memoryBudgetGB', '1e300'],
])('a file whose %s is %s fails INVALID_ARGUMENT, naming the file and the key', (key, value) => {
  const file = config(`{ "${key}": ${value} }`)
  expect(() => machineLimits({}, file)).toThrow(
    expect.objectContaining({
      code: 'INVALID_ARGUMENT',
      message: expect.stringContaining(`${key} in ${file}`),
    }),
  )
})

it('a key that is no limit fails, naming the file and the key', () => {
  const file = config('{ "slots": 2, "engineSlots": 4 }')
  expect(() => machineLimits({}, file)).toThrow(
    expect.objectContaining({
      code: 'INVALID_ARGUMENT',
      message: expect.stringContaining(`${file} sets engineSlots,`),
    }),
  )
})

it.each(['{ "slots": ', '[2]'])('a file of %s, no JSON object, fails naming the file', (text) => {
  const file = config(text)
  expect(() => machineLimits({}, file)).toThrow(
    expect.objectContaining({ code: 'INVALID_ARGUMENT', message: expect.stringContaining(file) }),
  )
})

it('a variable that is no number fails INVALID_ARGUMENT naming it', () => {
  expect(() => machineLimits({ ENGINE_RUNTIME_SLOTS: 'four' }, missing)).toThrow(
    expect.objectContaining({
      code: 'INVALID_ARGUMENT',
      message: expect.stringContaining('ENGINE_RUNTIME_SLOTS'),
    }),
  )
})
