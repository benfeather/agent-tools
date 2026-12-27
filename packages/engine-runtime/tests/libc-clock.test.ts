import { expect, it } from 'vitest'

import { libcClock } from '../src/libc.ts'

// This OS's libc, and its CLOCK_MONOTONIC's id.
const [library, monotonic] =
  process.platform === 'linux' ? ['libc.so.6', 1] : ['/usr/lib/libSystem.B.dylib', 6]

it("reads libc's clocks in milliseconds, and none it doesn't have", () => {
  const clock = libcClock(library)
  const first = clock?.(monotonic) ?? Number.NaN
  expect(clock?.(monotonic)).toBeGreaterThanOrEqual(first)
  expect(clock?.(99)).toBeNull()
  expect(libcClock('/nonexistent/libc.so')).toBeNull()
})
