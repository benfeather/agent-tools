// The policy steps the gate takes from the profile.
import { ownEnv } from '@agent-tools/engine-runtime'
import { afterEach, expect, it } from 'vitest'

import { policySteps } from '../../src/verify/policies.ts'
import { fixture } from '../support/fixtures.ts'

const fixtures: ReturnType<typeof fixture>[] = []
afterEach(() => {
  for (const f of fixtures.splice(0)) f.close()
})

/**
 * The names of the policy steps a gate runs under a profile.
 * @param profile - The profile; the fixture's own, with every policy, when left out.
 * @returns The names.
 */
function stepsUnder(profile?: object): string[] {
  const f = fixture()
  fixtures.push(f)
  if (profile !== undefined)
    f.write('godot-cli.json', JSON.stringify({ version: 1, devShell: 'none', ...profile }))
  const ctx = { ws: f.ws, env: ownEnv(), signal: new AbortController().signal }
  return policySteps(ctx).map((step) => step.name)
}

it('the gate runs the policy steps its profile sets up, but those it turns off', () => {
  expect(stepsUnder()).toEqual(expect.arrayContaining(['names', 'profile', 'links', 'scenarios']))
  const bare = stepsUnder({})
  expect(bare).toEqual(expect.arrayContaining(['profile', 'links', 'assets']))
  expect(bare).not.toContain('names')
  expect(bare).not.toContain('scenarios')
  const off = stepsUnder({ policies: { links: false, assets: false } })
  expect(off).toContain('profile')
  expect(off).not.toContain('links')
  expect(off).not.toContain('assets')
})
