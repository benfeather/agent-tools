// A command's help gives every word its fields' descriptions say.
import { expect, it } from 'vitest'

import { commandTree } from '../../src/core/command.ts'
import { renderUsage, type CommandUsage } from '../../src/core/usage.ts'
import { loadOperations } from '../../src/registry.ts'

await loadOperations()
await import('../../src/extensions/merge/index.ts')

const everyCommand = (command: CommandUsage): CommandUsage[] => [
  command,
  ...Object.values(command.subCommands).flatMap((child) => everyCommand(child)),
]

const words = (text: string): string => text.split(/\s+/u).filter(Boolean).join(' ')

it("every command's --help keeps every word of its descriptions", () => {
  for (const command of everyCommand(commandTree())) {
    const help = words(renderUsage(command))
    const described = [
      command.meta.description,
      ...Object.values(command.args).map((arg) => arg.description ?? ''),
      ...Object.values(command.subCommands).map((child) => child.meta.description),
    ]
    for (const text of described) expect(help).toContain(words(text))
  }
})
