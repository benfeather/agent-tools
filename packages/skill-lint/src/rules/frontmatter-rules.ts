import type { Rule } from '../rule.ts'
import { descriptionBudget } from './description-budget.ts'
import { descriptionTrigger } from './description-trigger.ts'
import { nameMatchesFolder } from './name-matches-folder.ts'

/** The rules on a skill's name and description. Each is quiet when its field is missing. */
export const frontmatterRules: readonly Rule[] = [
  nameMatchesFolder,
  descriptionBudget,
  descriptionTrigger,
]
