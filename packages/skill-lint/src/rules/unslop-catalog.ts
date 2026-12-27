import { UNSLOP_RULE_IDS } from '../rule-id.ts'
import type { Rule } from '../rule.ts'

/** The unslop catalog's path in the skill that carries it. */
export const CATALOG = 'references/unslop.md'

/** A catalog rule tagged as enforced here: its number opens the line and `[lint]` ends it. */
const TAGGED = /^\d+(?=\. .*\[lint\]$)/gmu

/**
 * A skill carrying the unslop catalog tags `[lint]` on exactly the rules the prose rule enforces,
 * so the catalog never claims a check that isn't run or hides one that is.
 *
 * @param skill - The skill to check.
 * @returns A finding per rule tagged but not enforced, or enforced but not tagged.
 */
export const unslopCatalog: Rule = (skill) => {
  const tagged = new Set(
    skill.markdown
      .get(CATALOG)
      ?.match(TAGGED)
      ?.map((n) => `unslop-${n}`),
  )
  if (tagged.size === 0) return []
  const enforced = new Set<string>(UNSLOP_RULE_IDS)
  const mismatched = [...tagged, ...enforced].filter(
    (rule) => !(tagged.has(rule) && enforced.has(rule)),
  )
  return mismatched.map((subject) => ({
    skill: skill.folder,
    rule: 'unslop-catalog',
    subject,
    where: CATALOG,
    detail: tagged.has(subject) ? 'tagged [lint], but not enforced' : 'enforced, so tag it [lint]',
  }))
}
