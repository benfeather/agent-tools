import { describe, expect, it } from 'vitest'

import { prose } from '../../src/rules/prose.ts'
import { skillOf } from '../fixtures.ts'

const lint = prose([])
const subjects = (markdown: Record<string, string>): string[] =>
  lint(skillOf(markdown)).map((finding) => finding.subject)

describe('prose', () => {
  it('names the unslop rule, the matched text and its line', () => {
    const [finding] = lint(skillOf({ 'SKILL.md': '# Title\n\nThis step is crucial.' }))
    expect(finding).toMatchObject({
      skill: 'memory-skill',
      rule: 'unslop-7',
      subject: 'crucial',
      where: 'SKILL.md:3',
    })
    expect(finding?.detail).toBeTypeOf('string')
  })

  it('reads SKILL.md and top-level references, not nested references or other folders', () => {
    const crucial = 'A crucial step.'
    expect(
      lint(
        skillOf({
          'SKILL.md': crucial,
          'references/guide.md': crucial,
          'references/vendored/guide.md': crucial,
          'assets/template.md': crucial,
        }),
      ).map((finding) => finding.where),
    ).toEqual(['SKILL.md:1', 'references/guide.md:1'])
  })

  it('skips the unslop catalog, which quotes every pattern it bans', () => {
    expect(subjects({ 'references/unslop.md': 'No AI vocabulary: crucial, delve.' })).toEqual([])
  })

  it('skips code blocks, inline code, link targets, URLs and quoted mentions', () => {
    const markdown = [
      '```',
      'a crucial — block',
      '```',
      'Run `delve --pivotal`, read [the guide](crucial.md) at https://x.dev/crucial,',
      'and write "to", not "in order to".',
    ].join('\n')
    expect(subjects({ 'SKILL.md': markdown })).toEqual([])
  })

  it('reads a quoted frontmatter description as prose', () => {
    const markdown = '---\nname: x\ndescription: "Delve into x. Use when needed."\n---\n'
    expect(subjects({ 'SKILL.md': markdown })).toEqual(['Delve'])
  })

  it('flags dashes used as dashes, not an en dash in a number range or a list marker', () => {
    const markdown = '- Run it — then stop.\n- Keep 1–3 lines - or fewer.'
    expect(subjects({ 'SKILL.md': markdown })).toEqual(['—', '-'])
  })

  it('exempts terms the glossary defines, plurals included, and nothing else', () => {
    const skill = skillOf({
      'SKILL.md': 'Each harness, and both harnesses, aim at the north star, not the ratchet.',
    })
    expect(prose(['Harness', 'North star'])(skill).map((finding) => finding.subject)).toEqual([
      'ratchet',
    ])
  })
})
