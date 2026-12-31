import { EvalsError } from './evals-error.ts'

/** The signals that ask a command to stop: Ctrl-C, and the one a session or a service ends with. */
const STOPS = ['SIGINT', 'SIGTERM'] as const

/**
 * Does some work that a signal cuts short rather than kills, so that what it has spent so far is
 * still recorded. A second signal ends the process at once.
 *
 * @param work - The work, given the signal to stop at.
 * @returns What it came to, when nothing interrupted it.
 * @throws EvalsError `interrupted` once the work has ended, when something did.
 */
export async function interruptible<T>(work: (stop: AbortSignal) => Promise<T>): Promise<T> {
  const controller = new AbortController()
  const stop = (): void => {
    controller.abort()
  }
  for (const signal of STOPS) process.once(signal, stop)
  try {
    const done = await work(controller.signal)
    if (!controller.signal.aborted) return done
    throw new EvalsError(
      'interrupted',
      'the run was cut off: it is recorded, and counts for nothing but what it cost',
    )
  } finally {
    for (const signal of STOPS) process.off(signal, stop)
  }
}
