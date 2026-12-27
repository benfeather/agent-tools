import type { Rule } from './rule.ts'
import { frontmatterRules } from './rules/frontmatter-rules.ts'
import { harnessNames } from './rules/harness-names.ts'
import { modelNames } from './rules/model-names.ts'
import { prose } from './rules/prose.ts'
import { relativeLinks } from './rules/relative-links.ts'
import { skillMdSize } from './rules/skill-md-size.ts'
import { topLevelEntries } from './rules/top-level-entries.ts'
import { unslopCatalog } from './rules/unslop-catalog.ts'

/**
 * Every house rule, run on every skill after `skills-ref validate`.
 *
 * @param glossary - The terms the repo's `GLOSSARY.md` defines, which the prose rule exempts.
 * @returns The rules.
 */
export function houseRules(glossary: readonly string[]): readonly Rule[] {
  return [
    ...frontmatterRules,
    topLevelEntries,
    relativeLinks,
    skillMdSize,
    harnessNames,
    modelNames,
    unslopCatalog,
    prose(glossary),
  ]
}
