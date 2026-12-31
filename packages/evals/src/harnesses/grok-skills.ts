import { posix } from 'node:path'

import { z } from 'zod'

import { EvalsError } from '../evals-error.ts'
import type { ExecResult } from '../exec.ts'
import type { SkillsListing } from '../harness.ts'

/**
 * Prints `grok inspect --json` as a session sees it. Grok unpacks its bundled skills when a session
 * first starts, and `inspect` names only what is on disk, so a session starts first: `/session-info`
 * is answered without a model, on a made-up one that needs no login. It all happens in a copy of the
 * config folder less its login, so the agent's own holds no trace of that session.
 */
const SCRIPT = `set -eu
dir=$(mktemp -d)
trap 'rm -rf "$dir"' EXIT
mkdir "$dir/.grok"
for file in "$GROK_HOME"/*; do
  [ "\${file##*/}" = auth.json ] || cp -R "$file" "$dir/.grok/"
done
export HOME="$dir" GROK_HOME="$dir/.grok"
cat >>"$GROK_HOME/config.toml" <<'TOML'

[model.listing]
model = "listing"
base_url = "http://127.0.0.1:9/v1"
api_key = "unused"
TOML
echo /session-info | grok -p --trust --model listing >&2
grok inspect --json
`

const INSPECTION = z.object({
  skills: z.array(
    z.object({ name: z.string(), source: z.object({ type: z.string(), path: z.string() }) }),
  ),
})

/**
 * Reads the skills from `grok inspect --json`. Grok renames `ours:verify` to `ours-verify`, so a
 * user-level skill, as the condition's are, goes by its folder's name.
 *
 * @param result - The listing's result.
 * @returns The names of the skills Grok loads, in the order listed.
 * @throws EvalsError `command-failed` when the listing failed or printed no report.
 */
function parseGrokSkills(result: ExecResult): readonly string[] {
  const { exitCode, stdout, stderr } = result
  if (exitCode !== 0) {
    throw new EvalsError('command-failed', `grok inspect exited ${exitCode}: ${stderr.trim()}`)
  }
  try {
    return INSPECTION.parse(JSON.parse(stdout)).skills.map(({ name, source }) =>
      source.type === 'user' ? posix.basename(posix.dirname(source.path)) : name,
    )
  } catch (error) {
    throw new EvalsError('command-failed', `grok inspect printed no report: ${stdout}`, {
      cause: error,
    })
  }
}

/** The skills Grok Build loads for the folder it is run in, asked without a model call. */
export const grokSkillsListing: SkillsListing = {
  command: ['sh', '-c', SCRIPT],
  parse: parseGrokSkills,
}
