import { describe, expect, it } from 'vitest'

import { BUDGETS } from '../../src/budgets.ts'
import { descriptionTrigger } from '../../src/rules/description-trigger.ts'
import { skillMdSize } from '../../src/rules/skill-md-size.ts'
import type { Skill } from '../../src/skill.ts'
import { skillOf } from '../fixtures.ts'

const withFrontmatter = (frontmatter: Skill['frontmatter']): Skill => ({
  ...skillOf({}),
  frontmatter,
})

describe('descriptionTrigger', () => {
  it.each(['Load when your brief says so.', 'Use it to plan.'])(
    'accepts the trigger clause in "%s"',
    (description) => {
      expect(descriptionTrigger(withFrontmatter({ description }))).toEqual([])
    },
  )
})

describe('skillMdSize', () => {
  it('counts bytes, not characters', () => {
    const text = 'é'.repeat(BUDGETS.skillMdBytes / 2 + 1)
    expect(skillMdSize(skillOf({ 'SKILL.md': text }))).toHaveLength(1)
  })
})
