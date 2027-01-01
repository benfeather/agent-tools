// Post-import scripts: an EditorScenePostImport a .import file names in import_script/path. Godot
// keys a reimport on the source and its .import params, never the script's contents, so godot-cli
// records, for each source, the script's hash and the import it made with it. A record vouches for
// that import alone: a source absent from the last import, or one Godot has imported since, has to
// be imported again. Files the script preloads or loads are not tracked.
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'

import { files, type Workspace } from '@agent-tools/engine-runtime'
import { z } from 'zod'

import { hiddenFromImport } from '../change/place.ts'
import { stateFolder } from '../core/context.ts'
import { cacheEntry, md5 } from './import-output.ts'

/** A post-import script and those of its sources that must be reimported with it. */
export type ScriptChange = {
  /** The script, as the .import files name it (res://...). */
  readonly script: string
  /** The sources, by their path in the checkout. */
  readonly sources: readonly string[]
}

const resourcePath = z.string().refine(
  (path) =>
    path.startsWith('res://') &&
    path
      .slice('res://'.length)
      .split('/')
      .every((part) => part !== '' && part !== '.' && part !== '..'),
)

/** An import godot-cli made of a source through its post-import script. */
const sourceImport = z
  .object({
    /** The hash of the script's bytes. */
    script: z.string(),
    /** The hash of the .md5 entry Godot wrote, which holds the md5s of the source and its output. */
    entry: z.string(),
  })
  .readonly()
export type SourceImport = z.infer<typeof sourceImport>

const record = z.record(z.string(), sourceImport)
type ImportRecord = Readonly<z.infer<typeof record>>

/**
 * Where a checkout keeps each source's last import through a post-import script.
 * @param root - The root folder.
 * @returns Where a checkout keeps each source's last import through a post-import script.
 */
const recordPath = (root: string): string => join(stateFolder(root), 'post-import-scripts.json')

/**
 * Each post-import script the checkout's .import files name, with the sources naming it.
 * @param ws - The checkout.
 * @param paths - The checkout's files.
 * @returns Each post-import script the checkout's .import files name, with the sources naming it.
 */
function scriptUsers(ws: Workspace, paths: readonly string[]): Map<string, string[]> {
  const memo = new Map<string, boolean>()
  const users = new Map<string, string[]>()
  for (const path of paths) {
    if (!path.endsWith('.import') || hiddenFromImport(ws, path, memo)) continue
    const text = readFileSync(join(ws.root, path), 'utf8')
    const parsed = resourcePath.safeParse(
      /^import_script\/path="(res:\/\/[^"]+)"/mu.exec(text)?.[1],
    )
    if (!parsed.success) continue
    const script = parsed.data
    users.set(script, [...(users.get(script) ?? []), path.slice(0, -'.import'.length)])
  }
  return users
}

/**
 * The hash of a script's bytes, or undefined when it is missing, which keeps it changed.
 * @param root - The root folder.
 * @param script - The script.
 * @returns The hash of a script's bytes, or undefined when it is missing, which keeps it changed.
 */
function hashOf(root: string, script: string): string | undefined {
  try {
    return createHash('sha256')
      .update(readFileSync(join(root, script.slice('res://'.length))))
      .digest('hex')
  } catch {
    return undefined
  }
}

/**
 * The hash of a source's .md5 entry in an import cache, or undefined when it has none.
 * @param root - The folder whose .godot holds the cache.
 * @param source - The source.
 * @returns The hash of a source's .md5 entry in an import cache, or undefined when it has none.
 */
function entryHash(root: string, source: string): string | undefined {
  const path = join(root, cacheEntry(source))
  return existsSync(path) ? md5(readFileSync(path)) : undefined
}

/**
 * The recorded imports, by source. An unreadable or older-format record vouches for none.
 * @param root - The root folder.
 * @returns The recorded imports, by source.
 */
function recorded(root: string): ImportRecord {
  try {
    return record.parse(JSON.parse(readFileSync(recordPath(root), 'utf8')))
  } catch {
    return {}
  }
}

/** A post-import script, every source naming it, and its hash, undefined when it is missing. */
export type ScriptUse = ScriptChange & { readonly hash: string | undefined }

/** What an import starts from: the scripts as planned, and what the cache's record vouches for. */
export type ScriptRecordPlan = {
  readonly uses: readonly ScriptUse[]
  /** The recorded imports that match both the cache and the script as planned, by source. */
  readonly current: ReadonlyMap<string, SourceImport>
  /** The scripts with a source that lacks one, with those sources. */
  readonly recording: readonly ScriptChange[]
}

/**
 * Compares this checkout's scripts against the recorded imports of the cache an import starts from.
 * @param ws - The checkout.
 * @param cacheRoot - The checkout whose import cache and record are compared.
 * @param paths - The checkout's files, when the caller has already listed them.
 * @returns The script record plan.
 */
export function planPostImportScripts(
  ws: Workspace,
  cacheRoot: string,
  paths: readonly string[] = files(ws),
): ScriptRecordPlan {
  const previous = new Map(Object.entries(recorded(cacheRoot)))
  const current = new Map<string, SourceImport>()
  const uses = [...scriptUsers(ws, paths)].map(([script, sources]) => ({
    script,
    sources,
    hash: hashOf(ws.root, script),
  }))
  for (const { sources, hash } of uses)
    for (const source of sources) {
      const last = previous.get(source)
      if (last !== undefined && last.script === hash && last.entry === entryHash(cacheRoot, source))
        current.set(source, last)
    }
  return { uses, current, recording: lacking(uses, (source) => current.has(source)) }
}

/**
 * The scripts with a source that lacks a current import, each with those sources.
 * @param uses - The scripts.
 * @param has - Whether a source has one.
 * @returns The scripts with a source that lacks a current import, each with those sources.
 */
const lacking = (
  uses: readonly ScriptUse[],
  has: (source: string) => boolean,
): readonly ScriptChange[] =>
  uses
    .map(({ script, sources }) => ({ script, sources: sources.filter((source) => !has(source)) }))
    .filter(({ sources }) => sources.length > 0)

/**
 * Lists the scripts whose current bytes no recorded import vouches for in some source, with those
 * sources.
 * @param ws - The checkout.
 * @param paths - The checkout's files, when the caller has already listed them.
 * @returns The script change list.
 */
export function changedPostImportScripts(
  ws: Workspace,
  paths?: readonly string[],
): readonly ScriptChange[] {
  return planPostImportScripts(ws, ws.root, paths).recording
}

/**
 * Records each source's import through its script: the one just made, when it wrote fresh output and
 * the script kept its planned bytes throughout, or the earlier one where its entry still stands. The
 * rest stay pending.
 *
 * @param ws - The checkout whose record to write.
 * @param project - The private project the import ran in.
 * @param plan - The plan made before the import (planPostImportScripts).
 * @param fresh - Whether the import wrote a source fresh valid output (freshImport).
 * @returns The script change list.
 */
export function commitPostImportScripts(
  ws: Workspace,
  project: string,
  plan: ScriptRecordPlan,
  fresh: (source: string) => boolean,
): readonly ScriptChange[] {
  const records = new Map<string, SourceImport>()
  for (const { script, sources, hash } of plan.uses) {
    const planned = hash === hashOf(ws.root, script) ? hash : undefined
    for (const source of sources) {
      const entry = entryHash(project, source)
      const last = plan.current.get(source)
      if (last !== undefined && last.entry === entry) records.set(source, last)
      else if (planned !== undefined && entry !== undefined && fresh(source))
        records.set(source, { script: planned, entry })
    }
  }
  const path = recordPath(ws.root)
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(path, `${JSON.stringify(Object.fromEntries(records), null, 2)}\n`)
  return lacking(plan.uses, (source) => records.has(source))
}

/**
 * The fix for a changed post-import script while an editor owns the import cache. godot-cli records
 * a script only after its own headless import, since it can't tell which version of the script the
 * editor ran (an editor may keep an old one cached).
 */
export const editorPostImportFix =
  "Close the editor and run godot-cli import, which reimports their sources and records the scripts. Reimporting them in the editor (the Import dock's Reimport) updates its cache meanwhile, but godot-cli keeps naming them until its own import, as it can't tell which version of the script the editor ran."

/** The post-import scripts an import left pending and the fix, or nothing when none is. */
export type PendingReport =
  | Record<string, never>
  | { readonly pendingPostImportScripts: readonly string[]; readonly next: string }

/**
 * A report of the scripts an import left pending, naming each and the fix.
 *
 * @param pending - The scripts left pending (commitPostImportScripts).
 * @param next - What fixes them.
 * @returns A report of the scripts an import left pending, naming each and the fix.
 */
export function pendingReport(pending: readonly ScriptChange[], next: string): PendingReport {
  return pending.length === 0
    ? {}
    : { pendingPostImportScripts: pending.map(({ script }) => script), next }
}
