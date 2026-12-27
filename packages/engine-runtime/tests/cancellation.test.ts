import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import { afterEach, expect, it } from 'vitest'

import { ownEnv } from '../src/own-env.ts'
import { checkout, until } from './fixtures.ts'

const closing: (() => void)[] = []
afterEach(() => {
  for (const close of closing.splice(0)) close()
})

const module = join(import.meta.dirname, '../src/cancellation.ts')

/**
 * A Bun script that runs cancellably (with its parent, when asked) and writes why it stopped.
 * @param out - Where the script writes.
 * @param withParent - Whether it runs under a parent.
 * @returns The script.
 */
const script = (out: string, withParent: boolean) =>
  `import { writeFileSync } from 'node:fs'
import { runCancellation } from '${module}'
const { signal } = runCancellation(${String(withParent)})
signal.addEventListener('abort', () => { writeFileSync('${out}', String(signal.reason.message)); process.exit(0) })
console.log('ready')
setInterval(() => {}, 1000)`

it('cancels a run on SIGTERM, naming the signal', async () => {
  const { ws, close } = checkout()
  closing.push(close)
  const out = join(ws.root, 'why')
  const child = Bun.spawn([process.execPath, '-e', script(out, false)], { stdout: 'pipe' })
  await child.stdout.getReader().read()
  child.kill('SIGTERM')
  await child.exited
  expect(readFileSync(out, 'utf8')).toMatch(/Received SIGTERM/u)
})

it('cancels a run whose parent exits, when it watches its parent', async () => {
  const { ws, close } = checkout()
  closing.push(close)
  const out = join(ws.root, 'why')
  // The parent exits once the run watches it: a run that starts after its parent exits watches the
  // process that adopts it instead. A run that dies first ends the wait too.
  const runner = `${process.execPath} -e "$SCRIPT" > "$READY" & while [ ! -s "$READY" ] && kill -0 $!; do sleep 0.05; done`
  const parent = Bun.spawn(['sh', '-c', runner], {
    env: { ...ownEnv(), SCRIPT: script(out, true), READY: join(ws.root, 'ready') },
  })
  await parent.exited
  await until(() => existsSync(out))
  expect(readFileSync(out, 'utf8')).toMatch(/Parent process \d+ exited/u)
})
