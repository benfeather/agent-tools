import { availableParallelism, hostname, loadavg } from 'node:os'

import { spawnExec } from './exec.ts'
import { askedGraderFor, GRADER_TIMEOUT_MS } from './harnesses/all.ts'
import type { RecordedContext } from './run-fixture.ts'
import { bubblewrapSeal, type Seal } from './seal.ts'
import { sandboxExecSeal } from './seal-macos.ts'

/**
 * Picks how an operating system seals an agent.
 *
 * @param platform - The operating system.
 * @returns Its seal, which refuses where there is none.
 */
export function sealFor(platform: NodeJS.Platform): Seal {
  return platform === 'darwin' ? sandboxExecSeal : bubblewrapSeal(platform)
}

/** This machine: its commands, clock, environment and load, the seal it can put on an agent, and who answers asked checks. */
export const machine: RecordedContext = {
  exec: spawnExec,
  now: () => new Date(),
  parentEnv: Bun.env,
  graderTimeoutMs: GRADER_TIMEOUT_MS,
  askedGraderFor,
  seal: sealFor(process.platform),
  host: () => ({ name: hostname(), cores: availableParallelism(), load: loadavg() }),
}
