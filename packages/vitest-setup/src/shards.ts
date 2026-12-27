// How `--shard` splits a suite. Vitest splits by a hash of each path, which put most of godot-cli's
// slow engine tests in one half. Neighbours by path cost about the same, so they are dealt out in turn.
import { BaseSequencer } from 'vitest/node'
import type { TestSpecification } from 'vitest/node'

/**
 * One shard of a suite: every `count`th file by path.
 * @param files - The whole suite.
 * @param shard - Which shard.
 * @param shard.index - Its number, from 1.
 * @param shard.count - How many there are.
 * @returns The shard's files.
 */
export function shardOf<File extends Pick<TestSpecification, 'moduleId'>>(
  files: readonly File[],
  { index, count }: Readonly<{ index: number; count: number }>,
): File[] {
  // Code units, not a locale's order, so every machine deals alike
  const byPath = files.toSorted((a, b) => (a.moduleId < b.moduleId ? -1 : 1))
  return byPath.filter((_, at) => at % count === index - 1)
}

/** Vitest's own order of files, with its shards dealt out by {@link shardOf}. */
export class DealtShards extends BaseSequencer {
  /**
   * The files of the shard this run was asked for.
   * @param files - The whole suite.
   * @returns The shard's files.
   */
  public override shard(files: TestSpecification[]): Promise<TestSpecification[]> {
    const { shard } = this.ctx.config
    return Promise.resolve(shard ? shardOf(files, shard) : files)
  }
}
