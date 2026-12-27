import { describe, expect, it } from 'vitest'

import { UNSLOP_RULE_IDS } from '../../src/rule-id.ts'
import { CATALOG, unslopCatalog } from '../../src/rules/unslop-catalog.ts'
import { skillOf } from '../fixtures.ts'

const [first, ...rest] = UNSLOP_RULE_IDS
const NOT_ENFORCED = 'unslop-999'

/**
 * Lints a catalog that tags the given rules.
 *
 * @param rules - The rules tagged `[lint]`.
 * @returns Each finding's subject.
 */
function subjects(rules: readonly string[]): string[] {
  const lines = rules.map((rule) => `${rule.replace('unslop-', '')}. A rule. [lint]`)
  const catalog = ['1. A rule that needs judgement.', ...lines, ''].join('\n')
  return unslopCatalog(skillOf({ [CATALOG]: catalog })).map((finding) => finding.subject)
}

describe('unslopCatalog', () => {
  it('accepts a catalog that tags exactly the enforced rules', () => {
    expect(subjects(UNSLOP_RULE_IDS)).toEqual([])
  })

  it('flags an enforced rule left untagged and a tagged rule not enforced', () => {
    expect(subjects([...rest, NOT_ENFORCED]).toSorted()).toEqual([first, NOT_ENFORCED].toSorted())
  })

  it('leaves alone a catalog that tags nothing, and a skill without one', () => {
    expect(subjects([])).toEqual([])
    expect(unslopCatalog(skillOf({}))).toEqual([])
  })
})
