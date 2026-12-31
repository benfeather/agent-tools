import type { TurnGate } from '../harness.ts'
import { SAVED_AT } from './codex-calls.ts'

/** The gate's script, by path relative to the sandbox's HOME. */
const SCRIPT = '.codex/gate.sh'

/** Waives the review of hooks; a CLI without it has no such hooks. */
const WAIVER = '--dangerously-bypass-hook-trust'

/**
 * Refuses a tool when the model call that asks for it is past the last, going by the session log
 * Codex names in the hook's input and counting its calls as `codexCalls` does. Codex logs a call's
 * tools before it runs them, so a tool belongs to the last call begun while that one is unfinished or
 * has a tool yet to return, and to the next one otherwise. Input that doesn't name one log, and a
 * log that is missing or holds nothing of a session, refuse the tool too.
 *
 * @param maxTurns - The calls whose tools may run.
 * @returns A POSIX shell script.
 */
function gateScript(maxTurns: number): string {
  const refusal = JSON.stringify({
    hookSpecificOutput: {
      hookEventName: 'PreToolUse',
      permissionDecision: 'deny',
      permissionDecisionReason: 'No more tool calls in this session.',
    },
  })
  return `input=$(cat)
case $input in
  *'"transcript_path":"'*'"transcript_path":"'*) exit 2 ;;
esac
log=$(printf '%s\\n' "$input" | sed -n 's/.*"transcript_path":"\\([^"]*\\)".*/\\1/p')
[ -f "$log" ] && [ -r "$log" ] && [ -s "$log" ] || exit 2
awk -v max=${maxTurns} '
function begin() { if (!open) { calls++; open = 1 } }
/"type":"response_item"/ { seen = 1 }
/"timestamp":"${SAVED_AT}"/ { next }
/"type":"token_usage_record"/ { begin(); open = 0; next }
/"type":"response_item"/ {
  id = match($0, /"call_id":"[^"]*"/) ? substr($0, RSTART, RLENGTH) : ""
  if ($0 ~ /"type":"[a-z_]*_output"/) {
    if (id in asked) { delete asked[id]; waiting-- }
    open = 0
  } else if ($0 ~ /"type":"[a-z_]*_call"/) {
    begin()
    if (id != "" && !(id in asked)) { asked[id] = 1; waiting++ }
  } else if ($0 ~ /"role":"assistant"/ || $0 ~ /"type":"reasoning"/) begin()
}
END {
  if (!seen) exit 2
  if (calls + !(open || waiting) > max) exit 3
}
' "$log"
case $? in
  0) ;;
  3) echo '${refusal}' ;;
  *) exit 2 ;;
esac
`
}

/**
 * Gates Codex's tools with a hook it runs before each one. A hook that can't run refuses the tool
 * too, so a broken gate is never an open one. Codex runs only hooks its user has reviewed, which a
 * sandbox's HOME has none of but this, so the review is waived.
 *
 * @param maxTurns - The calls whose tools may run.
 * @returns The gate.
 */
export function codexGate(maxTurns: number): TurnGate {
  const command = `sh "$CODEX_HOME/gate.sh"`
  const hook = { type: 'command', command, timeout: 15, onFailure: 'block' }
  return {
    files: {
      [SCRIPT]: gateScript(maxTurns),
      '.codex/hooks.json': JSON.stringify({ hooks: { PreToolUse: [{ hooks: [hook] }] } }),
    },
    args: [WAIVER],
    supported: { command: ['codex', 'exec', '--help'], shows: WAIVER },
    program: 'awk',
  }
}
