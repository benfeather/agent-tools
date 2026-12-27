import { Job } from '@agent-tools/engine-runtime'
import { describe, expect, it } from 'vitest'

import { checkout } from '../src/checkout.ts'
import { doctor } from '../src/doctor.ts'
import { stopGui } from '../src/gui-process.ts'
import { launchGui } from '../src/gui.ts'
import { freePort, guiSession } from './fake.ts'
import { unhurriedS } from './gui-deadline.ts'

/**
 * Doctor's gui section for `port`.
 * @param s - The GUI session doctor reports on.
 * @param port - The port the add-on is asked on.
 * @returns The gui section.
 */
async function guiReport(s: ReturnType<typeof guiSession>, port: number) {
  return (await doctor(s, checkout(s.cwd), port)).gui
}

describe('doctor', () => {
  it('says whether a session answers on the port, and whose it is', async () => {
    const s = guiSession('listen')
    const port = await freePort()
    expect(await guiReport(s, port)).toMatchObject({ reachable: false })
    try {
      await launchGui(s, checkout(s.cwd), { port, timeoutS: unhurriedS })
      expect(await guiReport(s, port)).toMatchObject({
        reachable: true,
        owned: true,
        started: [{ port }],
      })
    } finally {
      await stopGui(s, port)
    }
  })

  it("lists the checkout's running jobs", async () => {
    const s = guiSession('listen')
    const ws = checkout(s.cwd)
    const job = new Job(ws, 'blender-cli run', {})
    try {
      const report = await doctor(s, ws, await freePort())
      expect(report).toMatchObject({ jobs: [{ id: job.record.id, operation: 'blender-cli run' }] })
    } finally {
      job.finish('passed', null)
    }
  })
})
