import { expect, it } from 'vitest'

import { shardOf } from '../src/shards.ts'

it('every file is in exactly one shard, whatever order each machine lists them in', () => {
  const files = ['c', 'a', 'e', 'b', 'd'].map((moduleId) => ({ moduleId }))
  const shards = [1, 2, 3].flatMap((index) => {
    const listed = index === 2 ? files.toReversed() : files
    return shardOf(listed, { index, count: 3 })
  })
  expect(shards.map(({ moduleId }) => moduleId).toSorted()).toEqual(['a', 'b', 'c', 'd', 'e'])
})
