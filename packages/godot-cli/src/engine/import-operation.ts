import { z } from 'zod'

import { define } from '../core/operations.ts'
import { withSpill } from '../output/spill.ts'
import { importProject } from './godot.ts'

define({
  name: 'import',
  description:
    "Import the project headless into a private copy and bring back its .godot cache; never rewrites project.godot. Use it after adding assets or scripts; with an editor open it edits none of the editor's import files and only checks that the editor imported everything, listing under pendingPostImportScripts each post-import script with a source to reimport (below) once the editor is closed. Godot reimports a source only when it or its .import params change, never when the post-import script its .import names (import_script/path) does, so import records, for each source it gives fresh valid output, the script's hash and that import (under .tmp/godot-cli/), and reimports every source whose script or import is no longer the one recorded, listing them under postImportScripts; setup imports the same way. While an editor is open, engine runs refuse (STALE_IMPORTS) only a source recorded with another version of its script: one the editor imported itself passes, even if its script was put back since, until the first import after the editor closes. Only the script's own bytes count: after editing a file it preloads or loads, delete .tmp/godot-cli/post-import-scripts.json and run import, which reimports every source a post-import script names. A script with a source left without fresh valid output stays under pendingPostImportScripts, with next naming the fix. The headless import takes a slot of the machine's Godot pool, waiting while none is free. It refuses, with SETUP_REQUIRED, a checkout whose LFS files are still pointers (run setup). Godot rewrites the .import file of a source it fails to import to valid=false and skips that source on every later import, so each attempt starts, and a failed import ends, with every tracked .import file so rewritten put back from the index. An attempt fails on a nonzero exit, a timeout or an engine error in its output, and IMPORT_FAILED names the last attempt's reason, with each attempt's errors and log in its details; the errors Godot logs reimporting a model whose textures are missing, or whose meshes are empty, only warn, as do the lines engine.knownErrors names, listed under warnings. It ends with its spill, also changed: N files and the list (alsoChanged), when Godot changed files in the checkout beyond its .godot cache, such as a new asset's .import or a script's .uid, which the change may need to commit.",
  schema: z.object({}).strict(),
  job: true,
  exclusive: true,
  dev: true,
  handler: (ctx) => withSpill(ctx.ws, [], () => importProject(ctx)),
})
