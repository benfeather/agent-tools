import { dirname } from 'node:path'

import { describe, expect, it } from 'vitest'

import { blenderCommand, findBlender, pythonDir } from '../src/blender.ts'
import { fakeBlender } from './fake.ts'

describe('Blender', () => {
  it('$BLENDER names it, and its version is read', () => {
    const path = fakeBlender()
    expect(findBlender({ BLENDER: path })).toEqual({ path, version: '5.1.1' })
  })

  it('one older than 5.1 fails BLENDER_TOO_OLD', () => {
    expect(() => findBlender({ BLENDER: fakeBlender('4.5.3') })).toThrow(/4\.5\.3 .* too old/u)
  })

  it('an empty $BLENDER looks for blender on PATH', () => {
    const path = fakeBlender('6.0')
    expect(findBlender({ BLENDER: '', PATH: dirname(path) })).toEqual({ path, version: '6.0' })
  })

  it("with none on PATH, the macOS app's is found", () => {
    const path = fakeBlender()
    expect(findBlender({ PATH: '' }, path)).toEqual({ path, version: '5.1.1' })
  })

  it('a run is headless, factory, blendkit put on sys.path before its file and script', () => {
    const run = { script: '/s.py', args: ['--x'], blend: '/m.blend' }
    const command = blenderCommand('/b', run)
    expect(command).toEqual(expect.arrayContaining(['-b', '--factory-startup']))
    expect(command.slice(-5)).toEqual(['/m.blend', '--python', '/s.py', '--', '--x'])
    // Within the words before the file: Blender takes its arguments in order
    const own = command.slice(0, -5)
    const prelude = own[own.indexOf('--python-expr') + 1]
    expect(prelude).toContain(`sys.path.insert(0, ${JSON.stringify(pythonDir)})`)
    // The file a run opens may be one its Blender can't read: the version is asked first.
    expect(prelude).toContain('bpy.app.version')
  })
})
