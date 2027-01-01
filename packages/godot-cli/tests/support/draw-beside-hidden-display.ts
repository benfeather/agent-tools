// Draws on the real Xvfb while the number it would claim has a listener but no files, as another
// server with a /tmp of its own leaves it; prints both displays. Run in a private network.
import { once } from 'node:events'
import { createServer } from 'node:net'

import { ownEnv } from '@agent-tools/engine-runtime'

import { x11Sockets } from '../../src/core/desktop-display.ts'
import { machineDisplays } from '../../src/engine/x-display.ts'
import { withLinuxDisplay } from './linux-display.ts'

const number = machineDisplays.claim()
machineDisplays.release(number, process.pid)
const server = createServer()
server.listen(`\0${x11Sockets}/X${number}`)
await once(server, 'listening')
const drawn = await withLinuxDisplay(
  { render: 'software', env: ownEnv(), signal: new AbortController().signal },
  (display) => Promise.resolve(display['DISPLAY']),
)
server.close()
process.stdout.write(`:${number} ${drawn}\n`)
