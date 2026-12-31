import { describe, expect, it } from 'vitest'

import {
  askedGraderFor,
  graderFor,
  HARNESSES,
  leanGrader,
  namedGrader,
} from '../src/harnesses/all.ts'

describe('graderFor', () => {
  it('grades each harness’s runs with a model none of its tiers runs', () => {
    for (const [name, harness] of HARNESSES) {
      const grader = graderFor(name)
      expect(Object.values(harness.models)).not.toContain(grader.models.standard)
    }
  })
})

describe('askedGraderFor', () => {
  it('is the runs’ default grader in its lean call, with the prompt cache a second ask reads', () => {
    const request = { prompt: '', model: 'some-model', effort: 'medium' } as const
    for (const name of HARNESSES.keys()) {
      const [asked, judging] = [askedGraderFor(name), leanGrader(graderFor(name))]
      expect(asked.models.standard).toBe(graderFor(name).models.standard)
      expect(asked.command(request)).toEqual(judging?.command(request))
      expect(judging?.env).toHaveProperty('DISABLE_PROMPT_CACHING')
      expect(asked.env).not.toHaveProperty('DISABLE_PROMPT_CACHING')
    }
  })
})

describe('namedGrader', () => {
  it('judges on the named harness and model', () => {
    const grader = namedGrader('codex:some-model')
    expect(grader?.name).toBe('codex')
    expect(grader?.models.standard).toBe('some-model')
  })

  it.each(['codex:', 'unknown:some-model'])('refuses %j', (name) => {
    expect(namedGrader(name)).toBeUndefined()
  })
})
