import { constants, cpSync } from 'node:fs'
import { join } from 'node:path'

import type { Workspace } from '@agent-tools/engine-runtime'

import { freshImport, snapshotImports, type ImportSnapshot } from './import-output.ts'
import {
  commitDependencies,
  pendingReport,
  type PendingReport,
  type DependencyPlan,
} from './import-dependencies.ts'
import { cacheOriginPath, fileIndexPath } from './state.ts'

/** The import files of the sources that depend on other files before the private import. */
export type RecordingSnapshot = {
  /** The source artifacts a reimport must rewrite. */
  readonly before: ImportSnapshot
}

/**
 * Captures the import files that prove, after the import, which sources were reimported.
 * @param project - The project.
 * @param uses - The files depended on, with their sources.
 * @returns The recording snapshot.
 */
export function snapshotRecording(
  project: string,
  uses: DependencyPlan['uses'],
): RecordingSnapshot {
  return {
    before: snapshotImports(
      project,
      uses.flatMap(({ sources }) => sources),
    ),
  }
}

const invalidAfterImport =
  'Godot did not write fresh valid output for every source, or a file it depends on changed during the import. Check the import log and make a post-import script return the scene, then run godot-cli import again.'

/**
 * Copies a passed private import's cache back into the checkout, then records each source that
 * depends on other files (commitDependencies, freshImport), so the next import reimports only what
 * changes after the plan, and what this one failed.
 *
 * @param ws - The checkout imported.
 * @param project - The private project the import ran in.
 * @param plan - The planned dependencies and the pre-import snapshot.
 * @param filter - Which of the cache's files to copy back.
 * @returns The files left pending, a source of each without fresh output, with the fix.
 */
export function bringBackImport(
  ws: Workspace,
  project: string,
  plan: DependencyPlan & RecordingSnapshot,
  filter: (source: string) => boolean,
): PendingReport {
  // The file index goes last: a copy cut short leaves the old index, whose records a reimport's
  // fresh outputs never contradict, rather than records of outputs the cache lacks.
  const index = join(project, fileIndexPath)
  // The cache's origin record is the private copy's alone: a checkout's own cache needs none.
  const origin = join(project, cacheOriginPath)
  const copy = (only: (source: string) => boolean) => {
    cpSync(join(project, '.godot'), join(ws.root, '.godot'), {
      recursive: true,
      mode: constants.COPYFILE_FICLONE,
      preserveTimestamps: true,
      filter: (source) => source !== origin && only(source) && filter(source),
    })
  }
  copy((source) => source !== index)
  copy((source) => source === index || index.startsWith(`${source}/`))
  const pending = commitDependencies(ws, project, plan, (source) =>
    freshImport(project, source, plan.before),
  )
  return pendingReport(pending, invalidAfterImport)
}
