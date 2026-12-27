import { describe, expect, it } from 'vitest'

import { CONDITIONS_DIR, loadConditionsConfig } from '../src/conditions-config.ts'

describe('loadConditionsConfig', () => {
  it('reads the shipped config: instructions, and upstream pinned to full commits', async () => {
    const config = await loadConditionsConfig(CONDITIONS_DIR)
    expect(config.instructions).not.toBe('')
    expect(config.upstream.length).toBeGreaterThan(0)
    for (const source of config.upstream) expect(source.commit).toMatch(/^[0-9a-f]{40}$/u)
  })
})
