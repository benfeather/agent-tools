import { readdir } from 'node:fs/promises'
import { join } from 'node:path'

import { SkillLintError } from './skill-lint-error.ts'

/**
 * Lists the skill folders in a skills directory: every visible subfolder, sorted.
 *
 * @param skillsDir - The directory holding one folder per skill.
 * @returns The path of each skill folder.
 * @throws SkillLintError `no-skills` when the directory is missing or holds no folder.
 */
export async function listSkillDirs(skillsDir: string): Promise<string[]> {
  const entries = await readdir(skillsDir, { withFileTypes: true }).catch(() => [])
  const dirs = entries
    .filter((entry) => entry.isDirectory() && !entry.name.startsWith('.'))
    .map((entry) => join(skillsDir, entry.name))
    .toSorted()
  if (dirs.length === 0) {
    throw new SkillLintError(
      'no-skills',
      `${skillsDir} holds no skill folder; name one with --skills`,
    )
  }
  return dirs
}
