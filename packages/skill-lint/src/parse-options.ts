import { parseArgs } from 'node:util'

import { SkillLintError } from './skill-lint-error.ts'

/** What a run was asked to do. Paths are as given, so relative ones start at the current folder. */
export type Options = {
  readonly skills: string
  readonly ratchet: string
  readonly specOnly: boolean
  readonly writeRatchet: boolean
  readonly help: boolean
}

/**
 * Reads the command line.
 *
 * @param args - The arguments after the program's name.
 * @returns The options, with the defaults for a repo that keeps its skills in `skills/`.
 * @throws SkillLintError `bad-usage` on an unknown flag, a flag without its value, or a positional.
 */
export function parseOptions(args: readonly string[]): Options {
  try {
    const { values } = parseArgs({
      args: [...args],
      options: {
        skills: { type: 'string', default: 'skills' },
        ratchet: { type: 'string', default: 'skill-lint-ratchet.json' },
        'spec-only': { type: 'boolean', default: false },
        'write-ratchet': { type: 'boolean', default: false },
        help: { type: 'boolean', default: false },
      },
    })
    return {
      skills: values.skills,
      ratchet: values.ratchet,
      specOnly: values['spec-only'],
      writeRatchet: values['write-ratchet'],
      help: values.help,
    }
  } catch (error) {
    throw new SkillLintError('bad-usage', `${String(error)}; see skill-lint --help`)
  }
}
