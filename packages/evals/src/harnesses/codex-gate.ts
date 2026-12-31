import type { TurnGate } from '../harness.ts'

/** The gate's script, by path relative to the sandbox's HOME. */
const SCRIPT = '.codex/gate.sh'

/**
 * Refuses a tool when the model call that asks for it is past the last, going by the session log
 * Codex names in the hook's input. Codex logs a call's tools, then the call's tokens, then what each
 * tool returned, and logs all three before it starts the next tool or call. So a tool belongs to the
 * last call counted while one of that call's tools has yet to return, and to the next one otherwise.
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
  return `log=$(sed -n 's/.*"transcript_path":"\\([^"]*\\)".*/\\1/p')
awk -v max=${maxTurns} '
/"type":"token_usage_record"/ { calls++; asked = 0; next }
/"type":"response_item"/ && match($0, /"call_id":"[^"]*"/) {
  id = substr($0, RSTART, RLENGTH)
  if ($0 ~ /"type":"[a-z_]*_call_output"/) { if (id in open) { delete open[id]; waiting-- } }
  else if ($0 ~ /"type":"[a-z_]*_call"/) { if (!(id in open)) { open[id] = 1; waiting++ }; asked = 1 }
}
END { if (calls + (asked || !waiting) > max) exit 3 }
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
    args: ['--dangerously-bypass-hook-trust'],
    program: 'awk',
  }
}
