import { writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { expect, it } from 'vitest'

import { admissionVariable, liveAdmission } from '../src/admission-record.ts'
import type { Engine } from '../src/admission-types.ts'
import { admit, enclosingAdmission } from '../src/index.ts'
import { readJson } from '../src/json-file.ts'
import { caller, headless, pools, rootRun, scratch, type CallRun } from './admission-support.ts'

/**
 * The error `admit` refuses `run` with.
 * @param run - The run.
 * @returns What it failed with.
 */
async function refusedWith(run: CallRun): Promise<unknown> {
  try {
    await admit(scratch(), run, () => Promise.resolve())
  } catch (error) {
    return error
  }
  throw new Error('admitted')
}

it('a run whose engine claims no whole number of bytes, or timed off the GPU, is refused', async () => {
  const none: Engine = { ...headless(), memory: { ...headless().memory, claimBytes: 0 } }
  expect(await refusedWith(rootRun('engine run', [none], caller()))).toMatchObject({
    code: 'INVALID_ARGUMENT',
  })
  const timed = { operation: 'frame timing', engines: [], timed: true, inside: caller() }
  expect(await refusedWith(timed)).toMatchObject({ code: 'INVALID_ARGUMENT' })
})

it("an admission held here encloses what it launches; another token's record, or a dead holder's, is no admission", async () => {
  const ws = scratch()
  await admit(ws, rootRun('engine run', [headless(2)], caller()), (held) => {
    expect(enclosingAdmission(held)).toMatchObject({ engines: true })
    const token = held.env[admissionVariable] ?? ''
    const path = join(pools(), 'admissions', `${token}.json`)
    const record = readJson<object>(path)
    writeFileSync(join(pools(), 'admissions', 'other.json'), JSON.stringify(record))
    expect(liveAdmission(pools(), { [admissionVariable]: 'other' })).toBeUndefined()
    writeFileSync(path, JSON.stringify({ ...record, pid: 2_147_483_647, identity: 'absent' }))
    expect(liveAdmission(pools(), held.env)).toBeUndefined()
    return Promise.resolve()
  })
})
