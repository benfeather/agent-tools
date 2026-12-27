import { assert, describe, expect, it } from 'vitest'

import { parseArguments } from '../src/args.ts'

describe('the command line', () => {
  it("run's own options sit before --, the script's after it", () => {
    expect(
      parseArguments([
        '--json',
        'run',
        '--gpu',
        '--blend',
        'a.blend',
        'bake.py',
        '--',
        '--size',
        '2',
      ]),
    ).toEqual({
      json: true,
      timeoutS: undefined,
      command: {
        kind: 'run',
        script: 'bake.py',
        args: ['--size', '2'],
        gpu: true,
        blend: 'a.blend',
      },
    })
  })

  it("a check's arguments are its own, parsed as it declares them", () => {
    const words = ['model.glb', '--json', 'audit.json']
    expect(parseArguments(['--timeout', '30', 'audit', ...words])).toMatchObject({
      json: false,
      timeoutS: 30,
      command: {
        kind: 'check',
        name: 'audit',
        args: words,
        values: { file: 'model.glb', json: 'audit.json' },
      },
    })
  })

  it('jobs: start takes a command, wait an ID and a timeout', () => {
    expect(parseArguments(['job', 'start', 'sheet', 'm.glb', 'o.png']).command).toEqual({
      kind: 'job start',
      argv: ['sheet', 'm.glb', 'o.png'],
    })
    expect(parseArguments(['job', 'wait', 'J', '--timeout', '5']).command).toEqual({
      kind: 'job wait',
      id: 'J',
      timeoutS: 5,
    })
    expect(parseArguments(['job', 'status']).command).toEqual({ kind: 'job status' })
  })

  it('job wait without --timeout waits minutes, yet ends inside a 10-minute shell call', () => {
    const { command } = parseArguments(['job', 'wait', 'J'])
    assert(command.kind === 'job wait')
    expect(command.id).toBe('J')
    const { timeoutS } = command
    expect(timeoutS).toBeGreaterThan(5 * 60)
    expect(timeoutS).toBeLessThan(10 * 60)
  })
})

describe("gui's command line", () => {
  it('gui and gui stop take the port given, gui the file beside it', () => {
    const command = (argv: readonly string[]) => parseArguments(argv).command
    expect(command(['gui', '--port', '9877', 'a.blend'])).toEqual({
      kind: 'gui',
      port: 9877,
      file: 'a.blend',
    })
    expect(command(['gui', 'stop', '--port', '9877'])).toEqual({ kind: 'gui stop', port: 9877 })
  })
})
