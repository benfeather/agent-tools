// engine run refuses the modes that have an operation of their own, which holds what they need.
import { expect, it } from 'vitest'

import { godotArgs } from '../../src/core/godot-args.ts'
import { refuseManagedMode } from '../../src/engine/managed-mode.ts'

it.each([
  { words: ['-e', '--path', '.'], instead: 'editor start' },
  { words: ['--import'], instead: 'godot-cli import' },
  { words: ['--export-release', 'Linux', 'out'], instead: 'godot-cli export' },
])('$words is refused for $instead', ({ words, instead }) => {
  expect(() => {
    refuseManagedMode(godotArgs(words))
  }).toThrow(expect.objectContaining({ message: expect.stringContaining(instead) as unknown }))
})

it('a script given such a flag after its own -- still runs', () => {
  expect(() => {
    refuseManagedMode(godotArgs(['-s', 'a.gd', '--', '--import']))
  }).not.toThrow()
})
