// The published project.schema.json, which editors check a profile against.
import { readFileSync } from 'node:fs'

import { expect, it } from 'vitest'
import { z } from 'zod'

import { projectConfigSchema } from '../../src/core/config.ts'

it('the published schema file is the source schema', () => {
  const file: unknown = JSON.parse(
    readFileSync(new URL('../../project.schema.json', import.meta.url), 'utf8'),
  )
  expect(file).toEqual(z.toJSONSchema(projectConfigSchema, { io: 'input' }))
})
