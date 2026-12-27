// The pid namespace a process runs in. A run started from a sandbox, or escalated out of one, sees
// other processes than its caller: a pid recorded in one namespace names nothing, or another
// process, in the other, so job and child records keep the namespace they were written in.

import { statSync } from 'node:fs'

let namespace: string | undefined

/**
 * The namespace /proc/self/ns/pid identifies, as namespaces(7) does: its device and inode
 * (`4:4026531836`); empty where it can't be read.
 * @returns Its device and inode, or an empty string.
 */
function readNamespace(): string {
  try {
    const { dev, ino } = statSync('/proc/self/ns/pid')
    return `${dev}:${ino}`
  } catch {
    return ''
  }
}

/**
 * This process's pid namespace, read once a process.
 * @returns The namespace.
 */
export function pidNamespace(): string {
  namespace ??= readNamespace()
  return namespace
}
