import type { Harness } from '../harness.ts'
import { reachedMaxTurns } from './claude-transcript.ts'
import { withoutRefreshToken } from './grok-login.ts'
import { grokSkillsListing } from './grok-skills.ts'
import { parseGrokTranscript } from './grok-transcript.ts'

/**
 * Hides the skills Grok bundles, by the folders it unpacks them to, so a condition may hold one of
 * the same name. The rest turns off what no run needs, as for Claude Code: sub-agents, workflows,
 * memory, feedback, questions nobody will answer, and MCP servers a repo sets up for other agents.
 */
const CONFIG_TOML = `check_for_update_on_startup = false

[skills]
ignore = ["~/.grok/bundled", "~/.grok/agent-host"]

[subagents]
enabled = false

[workflows]
enabled = false

[memory_v2]
enabled = false

[features]
ask_user_question = false
feedback = false
managed_config = false
telemetry = false

[compat.claude]
mcps = false

[compat.cursor]
mcps = false
`

/**
 * Keeps the agent's commands from reading the login out of Grok's environment or memory through
 * `/proc`, on Linux. Grok leaves it off by default, and a remote setting can turn it off anywhere but
 * here.
 */
const REQUIREMENTS_TOML = `[features]
proc_protection = true
`

/** Grok Build, Cursor's agent CLI, driven through `grok -p`; `cursor-agent` is the same program. */
export const grok: Harness = {
  name: 'grok',
  npmPackage: '@xai-official/grok',
  models: { fast: 'grok-4.5', standard: 'grok-4.6', deep: 'grok-4.7' },
  home: {
    configVar: 'GROK_HOME',
    configDir: '.grok',
    skillsDir: '.grok/skills',
    instructionsFile: '.grok/AGENTS.md',
    files: { '.grok/config.toml': CONFIG_TOML, '.grok/requirements.toml': REQUIREMENTS_TOML },
  },
  env: { GROK_DISABLE_EXPERIMENTS: '1' },
  // Only a prompt starting `/<skill>` loads the skill (`scripts/probe-grok.ts`).
  skillMention: {
    sigil: '/',
    anywhere: false,
    spelled: (skill) => skill.replaceAll(':', '-'),
  },
  // `grok inspect` in a trusted repo lists skills from both folders of each of these, in the
  // agent's folder and each folder up to the repo's root.
  projectSkillDirs: ['.grok', '.agents', '.claude', '.cursor'].flatMap((dir) => [
    `${dir}/skills`,
    `${dir}/commands`,
  ]),
  credentialVars: ['XAI_API_KEY'],
  loginFile: 'auth.json',
  unrenewableLogin: withoutRefreshToken,
  skillsListing: grokSkillsListing,
  // With no prompt argument, `-p` reads standard input. An untrusted folder loads no AGENTS.md.
  // `--no-wait-for-background`, which `grok --help` leaves out, ends the run with the agent's turn:
  // without it, a server the agent left running is waited on for 10 minutes, then fails the run.
  command: ({ model, effort }) => [
    'grok',
    '-p',
    '--model',
    model,
    '--effort',
    effort,
    '--output-format',
    'streaming-messages-json',
    '--trust',
    '--always-approve',
    '--no-wait-for-background',
    '--disallowed-tools',
    'SwitchMode,UpdateGoal',
  ],
  turnLimit: { flag: '--max-turns', reached: reachedMaxTurns },
  noReplay: "a session it imports never shows the model the condition's skills or instructions",
  parseTranscript: parseGrokTranscript,
}
