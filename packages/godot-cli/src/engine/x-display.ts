import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'

import { errorCode } from '@agent-tools/engine-runtime'

import { x11Sockets } from '../core/desktop-display.ts'

/** The first number claimed: above those desktops and `Xvfb -displayfd` count up to from 0. */
const firstNumber = 100

/**
 * A lock file's text, as X servers write and read it.
 * @param pid - The process it names.
 * @returns The text.
 */
const lockText = (pid: number): string => `${String(pid).padStart(10)}\n`

/** The machine's X display numbers, each claimed by X's own lock file for it. */
export type DisplayNumbers = Readonly<{
  /**
   * Claims a number from `from` up that no other server on the machine has, for release once its
   * server has stopped.
   */
  claim: (from?: number) => number
  /** Names in a claimed number's lock the process it lives as long as: its Xvfb, or a supervisor. */
  hold: (number: number, pid: number) => void
  /** Whether a number's lock names the process. */
  holds: (number: number, pid: number) => boolean
  /** Gives back a number whose lock names the process, once its server has stopped; else nothing. */
  release: (number: number, pid: number) => void
}>

/**
 * The unix sockets bound in this network namespace, as /proc/net/unix lists them: an abstract one
 * ends its line with an @ and its name. Empty where there is no /proc, as on macOS, which has no
 * abstract sockets either.
 * @returns The list.
 */
function boundSockets(): string {
  try {
    return readFileSync('/proc/net/unix', 'utf8')
  } catch {
    return ''
  }
}

/**
 * The X display numbers whose sockets are in a folder and whose lock files are in its parent.
 * Xvfb's own pick (-displayfd) takes no lock and sees only the servers of its network namespace, so
 * one in a private network, as a scenario's is, replaces the socket of another's display. A lock
 * file is seen from every namespace. A dead server's lock is passed over, not taken, as telling it
 * from one just made would race. A server with a /tmp of its own shows neither file here, yet its
 * abstract socket keeps another Xvfb in its network namespace off the number.
 * @param sockets - The folder.
 * @returns Its numbers.
 */
export function displayNumbers(sockets: string): DisplayNumbers {
  const socketOf = (number: number) => join(sockets, `X${number}`)
  const lockOf = (number: number) => join(dirname(sockets), `.X${number}-lock`)
  const lock = (number: number): boolean => {
    try {
      writeFileSync(lockOf(number), lockText(process.pid), { flag: 'wx' })
      return true
    } catch (error) {
      if (errorCode(error) === 'EEXIST') return false
      throw error
    }
  }
  const holds = (number: number, pid: number): boolean => {
    try {
      return readFileSync(lockOf(number), 'utf8') === lockText(pid)
    } catch (error) {
      if (errorCode(error) === 'ENOENT') return false
      throw error
    }
  }
  return {
    claim: (from = firstNumber) => {
      // Servers that start at once where the folder is missing would race to make it, and fail
      mkdirSync(sockets, { recursive: true, mode: 0o1777 })
      const bound = boundSockets()
      const inUse = (number: number) =>
        existsSync(socketOf(number)) || bound.includes(` @${socketOf(number)}\n`)
      let number = from
      while (inUse(number) || !lock(number)) number++
      return number
    },
    hold: (number, pid) => {
      writeFileSync(lockOf(number), lockText(pid))
    },
    holds,
    release: (number, pid) => {
      if (!holds(number, pid)) return
      rmSync(socketOf(number), { force: true })
      rmSync(lockOf(number), { force: true })
    },
  }
}

/** The display numbers of this machine's X servers. */
export const machineDisplays = displayNumbers(x11Sockets)
