import { join } from 'node:path'

import { describe, expect, it } from 'vitest'

import { houseRules } from '../src/house-rules.ts'
import { lintSkills } from '../src/lint-skills.ts'
import { RULE_IDS, UNSLOP_RULE_IDS } from '../src/rule-id.ts'
import { FIXTURES, loadFixture, passingExec } from './fixtures.ts'

// skills-ref checks the spec, and unslop-fixtures.test.ts lints each prose rule's fixture.
const ELSEWHERE = new Set<string>(['spec', ...UNSLOP_RULE_IDS])
const RULES = RULE_IDS.filter((rule) => !ELSEWHERE.has(rule))

describe('house rules', () => {
  it.each(['clean-skill', 'user-invoked'])('passes the clean %s fixture', async (folder) => {
    const skill = await loadFixture('clean', folder)
    expect(houseRules([]).flatMap((rule) => rule(skill))).toEqual([])
  })

  it.each(RULES)('catches the %s fixture', async (rule) => {
    const { findings } = await lintSkills(join(FIXTURES, rule), passingExec)
    expect(findings.map((finding) => finding.rule)).toContain(rule)
  })
})
