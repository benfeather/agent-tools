import { expect, it } from 'vitest'

import { asToolError, detailsObject, ToolError } from '../src/tool-error.ts'

it("a failure's details are an object to add to: its own fields, none, or itself under details", () => {
  expect(detailsObject({ a: 1 })).toEqual({ a: 1 })
  expect(detailsObject(null)).toEqual({})
  expect(detailsObject(undefined)).toEqual({})
  expect(detailsObject([1])).toEqual({ details: [1] })
  expect(detailsObject('why')).toEqual({ details: 'why' })
})

it('any failure is a ToolError: itself, CANCELLED once aborted, else INTERNAL_ERROR', () => {
  const own = new ToolError('BUSY', 'busy')
  expect(asToolError(own, true)).toBe(own)
  expect(asToolError(new Error('boom'), false)).toMatchObject({
    code: 'INTERNAL_ERROR',
    message: 'boom',
  })
  expect(asToolError('stopped', true)).toMatchObject({ code: 'CANCELLED', message: 'stopped' })
})
