#!/usr/bin/env bun
import { applyRatchet } from './apply-ratchet.ts'
import { spawnExec } from './exec.ts'
import { formatReport } from './format-report.ts'
import { lintSkills } from './lint-skills.ts'
import { type Options, parseOptions } from './parse-options.ts'
import { parseRatchet } from './parse-ratchet.ts'
import { SkillLintError } from './skill-lint-error.ts'
import { toRatchet } from './to-ratchet.ts'

const USAGE = `Usage: skill-lint [--skills <dir>] [--ratchet <file>] [--spec-only] [--write-ratchet]

Checks each skill folder with skills-ref validate and the house rules, then
holds the findings to the ratchet, the allowlist of known violations.

  --skills <dir>    the folder holding one folder per skill (default: skills)
  --ratchet <file>  the allowlist (default: skill-lint-ratchet.json; none is an empty one)
  --spec-only       check the agentskills.io spec alone, without the house rules
  --write-ratchet   record the current findings as the allowlist (a baseline; review its diff)

Exits 0 when clean, 1 on a new violation or a stale allowlist entry, 2 when it could not run.`

/**
 * Reads a file's text, or nothing if it does not exist.
 *
 * @param path - The file.
 * @returns Its text, or an empty string.
 */
async function readIfPresent(path: string): Promise<string> {
  const file = Bun.file(path)
  return (await file.exists()) ? file.text() : ''
}

/**
 * Lints the skills, then records or judges what it found.
 *
 * @param options - The command line's options.
 * @returns The exit code.
 */
async function run(options: Options): Promise<number> {
  const { skills, findings } = await lintSkills(options.skills, spawnExec, options)
  if (options.writeRatchet) {
    await Bun.write(options.ratchet, `${JSON.stringify(toRatchet(findings), undefined, 2)}\n`)
    console.log(`Recorded ${findings.length} findings in ${options.ratchet}`)
    return 0
  }
  const verdict = applyRatchet(findings, parseRatchet(await readIfPresent(options.ratchet)))
  console.log(formatReport({ skills, findings, verdict, ratchetPath: options.ratchet }).join('\n'))
  return verdict.unexpected.length + verdict.stale.length > 0 ? 1 : 0
}

try {
  const options = parseOptions(Bun.argv.slice(2))
  if (options.help) console.log(USAGE)
  else process.exitCode = await run(options)
} catch (error) {
  if (!(error instanceof SkillLintError)) throw error
  console.error(`skill-lint could not run (${error.reason}): ${error.message}`, error.cause ?? '')
  process.exitCode = 2
}
