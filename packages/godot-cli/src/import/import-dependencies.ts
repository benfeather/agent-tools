// What a source's import depends on besides itself: the post-import script its .import names in
// import_script/path, and the files a .glsl includes. Godot keys a reimport on the source and its
// .import params, never on those files, so godot-cli records, for each source, their hashes and the
// import it made with them. A record vouches for that import alone: a source absent from the last
// import, or one Godot has imported since, has to be imported again. Files a script preloads or
// loads are not tracked. An include is never followed further, as Godot fails to compile a .glsl
// whose include holds another.
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, posix } from 'node:path'

import { files, type Workspace } from '@agent-tools/engine-runtime'
import { z } from 'zod'

import { hiddenFromImport } from '../change/place.ts'
import { stateFolder } from '../core/context.ts'
import { editorPids } from '../core/editors.ts'
import { present } from '../core/narrow.ts'
import { cacheEntry, md5 } from './import-output.ts'

/** A file that imports depend on, and those of its sources that must be reimported with it. */
export type DependencyChange = {
  readonly kind: 'script' | 'include'
  /** The file (res://...). */
  readonly file: string
  /** The sources, by their path in the checkout. */
  readonly sources: readonly string[]
}

/** A post-import script and those of its sources that must be reimported with it, as reported. */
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

/** An import godot-cli made of a source that depends on other files. */
const sourceImport = z
  .object({
    /** The hash of each file it depended on (res://...). */
    files: z.record(z.string(), z.string()).readonly(),
    /** The hash of the .md5 entry Godot wrote, which holds the md5s of the source and its output. */
    entry: z.string(),
  })
  .readonly()
export type SourceImport = z.infer<typeof sourceImport>

const record = z.record(z.string(), sourceImport)
type ImportRecord = Readonly<z.infer<typeof record>>

/**
 * Where a checkout keeps the last import of each source that depends on other files.
 * @param root - The root folder.
 * @returns Where a checkout keeps the last import of each source that depends on other files.
 */
const recordPath = (root: string): string => join(stateFolder(root), 'import-dependencies.json')

/**
 * The files a .glsl includes, by the rule Godot reads them with: a line of its own, and a path
 * that is res:// or relative to the .glsl. A uid:// path comes out as a file that doesn't exist, so
 * its changes go unseen. One whose .import says to keep or skip it is never imported.
 * @param root - The root folder.
 * @param source - The .glsl.
 * @returns The files a .glsl includes (res://...).
 */
function includesOf(root: string, source: string): string[] {
  const settings = join(root, `${source}.import`)
  if (existsSync(settings) && !/^importer="glsl"$/mu.test(readFileSync(settings, 'utf8'))) return []
  const text = readFileSync(join(root, source), 'utf8')
  return [...text.matchAll(/^[ \t]*#include[ \t]*"([^"\n]+)"[ \t]*$/gmu)].map((match) => {
    const path = present(match[1], 'a path').trim()
    return `res://${
      path.startsWith('res://')
        ? posix.normalize(path.slice('res://'.length))
        : posix.join(posix.dirname(source), path)
    }`
  })
}

/**
 * The post-import script a source's .import file names.
 * @param settings - The .import file.
 * @returns The script, or none.
 */
function scriptOf(settings: string): string[] {
  const script = /^import_script\/path="(res:\/\/[^"]+)"/mu.exec(
    readFileSync(settings, 'utf8'),
  )?.[1]
  return resourcePath.safeParse(script).success ? [present(script, 'a script')] : []
}

/**
 * The source a file of the checkout speaks for, and the files it says the source depends on: a
 * .glsl its own includes, a .import file its post-import script.
 * @param root - The root folder.
 * @param path - The .glsl or .import file.
 * @returns The source, with the files and their kind.
 */
const namedBy = (
  root: string,
  path: string,
): { source: string; kind: DependencyChange['kind']; named: readonly string[] } =>
  path.endsWith('.glsl')
    ? { source: path, kind: 'include', named: includesOf(root, path) }
    : {
        source: path.slice(0, -'.import'.length),
        kind: 'script',
        named: scriptOf(join(root, path)),
      }

/**
 * Each file the checkout's sources depend on, with those sources.
 * @param ws - The checkout.
 * @param paths - The checkout's files.
 * @returns Each file the checkout's sources depend on, with those sources.
 */
function dependencies(ws: Workspace, paths: readonly string[]): readonly DependencyChange[] {
  const memo = new Map<string, boolean>()
  const found = new Map<string, { kind: DependencyChange['kind']; sources: Set<string> }>()
  for (const path of paths) {
    if (!/\.(?:glsl|import)$/u.test(path) || hiddenFromImport(ws, path, memo)) continue
    const { source, kind, named } = namedBy(ws.root, path)
    for (const file of named) {
      const sources = found.get(file)?.sources ?? new Set()
      found.set(file, { kind, sources: sources.add(source) })
    }
  }
  return [...found].map(([file, { kind, sources }]) => ({ kind, file, sources: [...sources] }))
}

/**
 * The hash of a file's bytes. A missing script has none, which keeps it changed. A missing include
 * has one of its own: it may be a name built into Godot, and a file added there later differs.
 * @param root - The root folder.
 * @param dependency - The file.
 * @param dependency.kind - Its kind.
 * @param dependency.file - Its path (res://...).
 * @returns The hash of a file's bytes, or undefined for a missing script.
 */
function hashOf(
  root: string,
  { kind, file }: Pick<DependencyChange, 'kind' | 'file'>,
): string | undefined {
  try {
    return createHash('sha256')
      .update(readFileSync(join(root, file.slice('res://'.length))))
      .digest('hex')
  } catch {
    return kind === 'include' ? 'missing' : undefined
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

/** A file, every source depending on it, and its hash, undefined for a missing script. */
export type DependencyUse = DependencyChange & { readonly hash: string | undefined }

/** What an import starts from: the files depended on as planned, and the cache's record. */
export type DependencyPlan = {
  readonly uses: readonly DependencyUse[]
  /** The recorded imports, by source, whether or not they still hold. */
  readonly previous: ReadonlyMap<string, SourceImport>
  /** The files with a source whose import the record doesn't vouch for, with those sources. */
  readonly recording: readonly DependencyChange[]
}

/**
 * Compares the files this checkout's sources depend on against the recorded imports of the cache an
 * import starts from.
 * @param ws - The checkout.
 * @param cacheRoot - The checkout whose import cache and record are compared.
 * @param paths - The checkout's files, when the caller has already listed them.
 * @returns The dependency plan.
 */
export function planDependencies(
  ws: Workspace,
  cacheRoot: string,
  paths: readonly string[] = files(ws),
): DependencyPlan {
  const previous = new Map(Object.entries(recorded(cacheRoot)))
  const uses = dependencies(ws, paths).map(({ kind, file, sources }) => ({
    kind,
    file,
    sources,
    hash: hashOf(ws.root, { kind, file }),
  }))
  return { uses, previous, recording: unvouched(uses, previous, cacheRoot) }
}

/**
 * The files with a source that meets the test, each with those sources.
 * @param uses - The files.
 * @param test - The test, given a source and the file it depends on.
 * @returns The files with a source that meets the test, each with those sources.
 */
const withSources = (
  uses: readonly DependencyUse[],
  test: (source: string, use: DependencyUse) => boolean,
): readonly DependencyChange[] =>
  uses
    .map((use) => ({
      kind: use.kind,
      file: use.file,
      sources: use.sources.filter((source) => test(source, use)),
    }))
    .filter(({ sources }) => sources.length > 0)

/**
 * The files with a source whose import in the cache isn't the one recorded with the file's hash.
 * @param uses - The files.
 * @param records - The recorded imports, by source.
 * @param cacheRoot - The folder whose .godot holds the cache.
 * @returns The files, each with those sources.
 */
const unvouched = (
  uses: readonly DependencyUse[],
  records: ReadonlyMap<string, SourceImport>,
  cacheRoot: string,
): readonly DependencyChange[] =>
  withSources(uses, (source, { file, hash }) => {
    const last = records.get(source)
    return (
      last === undefined ||
      last.files[file] !== hash ||
      hash === undefined ||
      last.entry !== entryHash(cacheRoot, source)
    )
  })

/**
 * Lists the files whose current bytes no recorded import vouches for in some source, with those
 * sources.
 * @param ws - The checkout.
 * @param paths - The checkout's files, when the caller has already listed them.
 * @returns The dependency change list.
 */
export function changedDependencies(
  ws: Workspace,
  paths?: readonly string[],
): readonly DependencyChange[] {
  return planDependencies(ws, ws.root, paths).recording
}

/**
 * The changed files (changedDependencies) that make the cache stale for an engine run. With an
 * editor open, whose own imports are everyday work, only those recorded with another hash count, so
 * an import it made with a file since put back passes until the first import after it closes.
 * @param ws - The checkout.
 * @param paths - The checkout's files, when the caller has already listed them.
 * @returns The dependency change list.
 */
export function staleDependencies(
  ws: Workspace,
  paths?: readonly string[],
): readonly DependencyChange[] {
  const { uses, previous, recording } = planDependencies(ws, ws.root, paths)
  if (recording.length === 0 || editorPids(ws).length === 0) return recording
  return withSources(uses, (source, { file, hash }) => {
    const last = previous.get(source)?.files[file]
    return last !== undefined && last !== hash
  })
}

/**
 * Records each source's import with the files it depends on: the one just made, when it wrote fresh
 * output and those files kept their planned bytes throughout. Any other source keeps its earlier
 * record, an absent one too, which still tells a later check that a file has changed since.
 *
 * @param ws - The checkout whose record to write.
 * @param project - The private project the import ran in.
 * @param plan - The plan made before the import (planDependencies).
 * @param fresh - Whether the import wrote a source fresh valid output (freshImport).
 * @returns The files left pending.
 */
export function commitDependencies(
  ws: Workspace,
  project: string,
  plan: DependencyPlan,
  fresh: (source: string) => boolean,
): readonly DependencyChange[] {
  const records = new Map(plan.previous)
  const imported = new Map<string, Record<string, string>>()
  const unsettled = new Set<string>()
  for (const use of plan.uses) {
    const { file, sources, hash } = use
    const settled = hash !== undefined && hash === hashOf(ws.root, use)
    for (const source of sources)
      if (settled) imported.set(source, { ...imported.get(source), [file]: hash })
      else unsettled.add(source)
  }
  for (const [source, hashes] of imported) {
    const entry = entryHash(project, source)
    if (!unsettled.has(source) && entry !== undefined && fresh(source))
      records.set(source, { files: hashes, entry })
  }
  const path = recordPath(ws.root)
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(path, `${JSON.stringify(Object.fromEntries(records), null, 2)}\n`)
  return unvouched(plan.uses, records, project)
}

/**
 * The post-import scripts among some changed files, as reports list them.
 * @param changes - The changed files.
 * @returns The post-import scripts, each with its sources.
 */
export const scriptChanges = (changes: readonly DependencyChange[]): readonly ScriptChange[] =>
  changes
    .filter(({ kind }) => kind === 'script')
    .map(({ file, sources }) => ({ script: file, sources }))

/**
 * The changed files of one kind.
 * @param kind - The kind.
 * @param changes - The changed files.
 * @returns The files (res://...).
 */
const filesOf = (
  kind: DependencyChange['kind'],
  changes: readonly DependencyChange[],
): readonly string[] => changes.filter((change) => change.kind === kind).map(({ file }) => file)

/** The changed files a report names, by kind, each list absent when empty. */
export type NamedChanges = {
  readonly postImportScripts?: readonly string[]
  readonly shaderIncludes?: readonly string[]
}

/**
 * The changed files a report names, by kind.
 * @param changes - The changed files.
 * @returns The changed files a report names, by kind.
 */
export function namedChanges(changes: readonly DependencyChange[]): NamedChanges {
  const scripts = filesOf('script', changes)
  const includes = filesOf('include', changes)
  return {
    ...(scripts.length > 0 ? { postImportScripts: scripts } : {}),
    ...(includes.length > 0 ? { shaderIncludes: includes } : {}),
  }
}

/**
 * The fix for a changed file that imports depend on while an editor owns the import cache. godot-cli
 * records a file only after its own headless import, since it can't tell which version of it the
 * editor used (an editor may keep an old script cached).
 */
export const editorDependencyFix =
  "Close the editor and run godot-cli import, which reimports their sources and records the files. Reimporting them in the editor (the Import dock's Reimport) updates its cache meanwhile, but godot-cli keeps naming them until its own import, as it can't tell which version of a file the editor used."

/** The changed files an import left pending and the fix, or nothing when none is. */
export type PendingReport =
  | Record<string, never>
  | {
      readonly pendingPostImportScripts?: readonly string[]
      readonly pendingShaderIncludes?: readonly string[]
      readonly next: string
    }

/**
 * A report of the changed files an import left pending, naming each and the fix.
 *
 * @param pending - The files left pending (commitDependencies).
 * @param next - What fixes them.
 * @returns A report of the changed files an import left pending, naming each and the fix.
 */
export function pendingReport(pending: readonly DependencyChange[], next: string): PendingReport {
  if (pending.length === 0) return {}
  const { postImportScripts, shaderIncludes } = namedChanges(pending)
  return {
    ...(postImportScripts ? { pendingPostImportScripts: postImportScripts } : {}),
    ...(shaderIncludes ? { pendingShaderIncludes: shaderIncludes } : {}),
    next,
  }
}
