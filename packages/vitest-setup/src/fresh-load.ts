// A module loaded afresh, as a new process loads it.
import { vi } from 'vitest'

/**
 * Loads a module afresh: resets the module registry, then runs `load`, which may mock what the
 * module imports before importing it.
 * @param load - Imports the module, after any vi.doMock of what it imports.
 * @returns The module, loaded anew.
 */
export function freshLoad<Module>(load: () => Promise<Module>): Promise<Module> {
  vi.resetModules()
  return load()
}
