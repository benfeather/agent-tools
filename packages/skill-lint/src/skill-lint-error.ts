/** Why the linter itself failed, as opposed to finding a violation. */
export type SkillLintReason =
  | 'bad-usage'
  | 'no-skills'
  | 'missing-program'
  | 'validator-failed'
  | 'git-failed'
  | 'bad-ratchet'

/** The linter could not run; `reason` says what stopped it. */
export class SkillLintError extends Error {
  readonly reason: SkillLintReason

  constructor(reason: SkillLintReason, message: string, options?: ErrorOptions) {
    super(message, options)
    this.name = 'SkillLintError'
    this.reason = reason
  }
}
