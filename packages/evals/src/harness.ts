import type { ExecResult } from './exec.ts'
import type { Thread } from './thread.ts'
import type { Tokens, Transcript } from './transcript.ts'

/** A model tier, as skills name them; each harness maps it to a model. */
export type Tier = 'fast' | 'standard' | 'deep'

/** Reasoning effort, in the levels every supported harness accepts. */
export type Effort = 'low' | 'medium' | 'high'

/**
 * Where a harness keeps its user-level state, as paths relative to the sandbox's HOME.
 * Its config directory is also named by `configVar`, so a parent's value can't leak in.
 */
export interface HomeLayout {
  /** The variable naming the config directory, such as `CLAUDE_CONFIG_DIR`. */
  readonly configVar: string
  readonly configDir: string
  /** Where the condition's skills go. */
  readonly skillsDir: string
  /** Where the condition's instructions go. */
  readonly instructionsFile: string
  /** Fixed files the harness needs, such as a config that turns off bundled skills. */
  readonly files: Readonly<Record<string, string>>
}

/**
 * How a prompt invokes a skill by name, which loads it with no tool call, so no tool call names
 * its path.
 */
export interface SkillMention {
  /** The character before the skill's name, such as `/`. */
  readonly sigil: string
  /** Whether a mention anywhere in the prompt loads the skill, rather than only one starting it. */
  readonly anywhere: boolean
  /**
   * Says what the CLI calls a skill, where that isn't its folder's name.
   *
   * @param skill - The folder's name.
   */
  readonly spelled?: (skill: string) => string
}

/** One headless invocation: what to ask and on which model. */
export interface AgentRequest {
  readonly prompt: string
  readonly model: string
  readonly effort: Effort
}

/** Runs a command in a scratch HOME holding only the harness's fixed files, with no credential. */
export type Probe = (command: readonly string[]) => Promise<ExecResult>

/**
 * A command that prints the skills a CLI loads without a model call, and how to read them. It
 * runs where the agent will run, with the agent's environment less its credential variables.
 */
export interface SkillsListing {
  readonly command: readonly string[]
  /**
   * Reads the skills from the command's result.
   *
   * @throws EvalsError `command-failed` when the result names none, such as when the command failed.
   */
  parse(result: ExecResult): readonly string[]
}

/** How a CLI is told to stop after a number of turns, and how its transcript says it did. */
export interface FlaggedLimit {
  /** The option that takes the number, such as `--max-turns`. */
  readonly flag: string
  /**
   * Tells whether the limit ended the run, rather than the agent finishing or failing.
   *
   * @param text - The command's stdout.
   */
  reached(text: string): boolean
}

/** What a CLI's own session log says so far. */
export interface SessionProgress {
  /** How many times the model was called and answered. */
  readonly calls: number
  /** Whether the last answer asked for tools and each has returned, so another call comes next. */
  readonly callsAgain: boolean
  /** Null when no call's usage is logged. */
  readonly tokens: Tokens | null
}

/** What makes a CLI refuse every tool of a model call past the last it may make. */
export interface TurnGate {
  /** The files it needs, by path relative to the sandbox's HOME. */
  readonly files: Readonly<Record<string, string>>
  /** What to add to the command line. */
  readonly args: readonly string[]
  /** How to tell that the installed CLI has it: a command, and what only such a CLI prints for it. */
  readonly supported: { readonly command: readonly [string, ...string[]]; readonly shows: string }
  /** The program it runs, which must be on the agent's `PATH`. */
  readonly program: string
}

/**
 * How the runner holds a CLI with no such option to a number of turns: a gate refuses the tools of
 * any call past the last, so none changes anything; the log the CLI keeps in its HOME is read as it
 * works, and the CLI stopped once it has made its calls; and what a call past the last said is cut
 * from the transcript.
 */
export interface WatchedLimit {
  /** The log, as a glob pattern relative to the sandbox's HOME. */
  readonly log: string
  /**
   * Reads the log, whose last line may be half written.
   *
   * @param text - The log so far.
   */
  progress(text: string): SessionProgress
  /**
   * Makes the gate.
   *
   * @param maxTurns - The calls whose tools may run.
   */
  gate(maxTurns: number): TurnGate
  /**
   * Cuts what any call past the last said.
   *
   * @param stdout - What the CLI printed.
   * @param log - Its finished log.
   * @param maxTurns - The calls to keep.
   */
  cut(stdout: string, log: string, maxTurns: number): string
}

/** How a harness is held to a number of turns, a turn being one model call. */
export type TurnLimit = FlaggedLimit | WatchedLimit

/** How a CLI is made to carry on a thread it never had. */
export interface ThreadReplay {
  /**
   * Writes the thread as the CLI saves its sessions.
   *
   * @param thread - What was said and done so far.
   * @param session - The agent's folder and its model.
   * @returns The files, by path relative to the sandbox's HOME.
   */
  files(
    thread: Thread,
    session: { readonly cwd: string; readonly model: string },
  ): Readonly<Record<string, string>>
  /** What to add to the command line so that the CLI carries on that session. */
  readonly args: readonly string[]
}

/** A login a CLI can use but never renew. */
export interface UnrenewableLogin {
  /** The variables that sign the CLI in, with no login file. */
  readonly env: Readonly<Record<string, string>>
  /** The values in the parent's login that nothing kept may hold: whoever reads one could use it. */
  readonly secrets: readonly string[]
}

/** A headless agent CLI, as the runner drives it. One adapter per harness. */
export interface Harness {
  readonly name: string
  /** The npm package that installs its CLI, for whoever lacks it. */
  readonly npmPackage?: string
  readonly models: Readonly<Record<Tier, string>>
  readonly home: HomeLayout
  readonly skillMention: SkillMention
  /**
   * Folders, relative to the agent's folder or any folder above it in the repo, that the CLI
   * loads skills from, as `scripts/probe-project-skills.sh` finds them.
   */
  readonly projectSkillDirs: readonly string[]
  /** Variables that authenticate the CLI, any one of which is enough; passed through from the parent. */
  readonly credentialVars: readonly string[]
  /**
   * A login file in the parent's config directory, linked into the sandbox's when no credential
   * variable is set, so a token refresh writes back to the parent's login.
   */
  readonly loginFile?: string
  /**
   * Turns the login file into variables that sign the CLI in but can't renew the login. A harness
   * with it gets those rather than the link, so its runs can be sealed. Its CLI must keep them from
   * the agent: out of what commands inherit, and out of reach through `/proc`.
   *
   * @param text - What the parent's login file holds.
   */
  unrenewableLogin?(text: string): UnrenewableLogin
  /** A variable naming a script the CLI sources before each shell command, such as `CLAUDE_ENV_FILE`. */
  readonly envFileVar?: string
  /** Variables each of the CLI's processes is given, such as the name its sessions are recorded under. */
  readonly env?: Readonly<Record<string, string>>
  /**
   * Asks the installed CLI what it switches on by default that the fixed files leave on, and
   * returns the fixed files with it switched off. Absent when the fixed files are enough.
   *
   * @param probe - Runs a command in a scratch HOME.
   * @param skills - The condition's skills, which must stay on.
   * @throws EvalsError `bad-condition` when switching the defaults off would switch one of them off.
   */
  settle?(probe: Probe, skills: readonly string[]): Promise<Readonly<Record<string, string>>>
  /** Lists the skills the CLI will load before the agent starts, so a run that would see the wrong ones costs nothing. */
  readonly skillsListing?: SkillsListing
  /**
   * The command line that runs the request headlessly in the current folder, printing a JSON Lines
   * transcript. It leaves the prompt out and reads it from standard input, since Linux refuses an
   * argument over 128 KB.
   */
  command(request: AgentRequest): readonly [program: string, ...args: string[]]
  /** Absent when the CLI can't be held to a number of turns. */
  readonly turnLimit?: TurnLimit
  /** Absent when the CLI can't be given a thread to carry on. */
  readonly replay?: ThreadReplay
  /** Why there is no `replay`, for a CLI whose own way to resume a thread won't do. */
  readonly noReplay?: string
  /**
   * Reads the transcript the command printed.
   *
   * @param text - The command's stdout.
   * @param skillsRoot - Where the condition's skills sit, for tools that name a skill rather than a path.
   */
  parseTranscript(text: string, skillsRoot: string): Transcript
}
