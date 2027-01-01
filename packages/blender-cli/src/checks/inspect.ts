// The inspect check's arguments and help: python/inspect_scene.py does the work.
import type { CheckArguments } from './arguments.ts'

const notes = `Prints what a file holds, one line per object: type, collection, dimensions (m), triangle count
(after modifiers), modifiers and materials. It lists each animated object's active action
and NLA tracks and strips, then the scene's units and images. Hidden objects, the SRC
collection and bones' custom shapes are marked, and the last two are left out of the triangle
total. Read-only: nothing is saved except the optional JSON report.

A GLB's own JSON (image URIs, material factors, extensions): a run script reads it with
blendkit.export.read_glb(path). No command edits it, since an edit is lost at the next export: fix
the build script and export again. For a GLB with no build script, edit it in plain python3:

  import json, struct
  path = "model.glb"
  data = open(path, "rb").read()
  size = struct.unpack_from("<I", data, 12)[0]
  gltf = json.loads(data[20 : 20 + size])
  gltf["materials"][0]["doubleSided"] = False  # the edit
  text = json.dumps(gltf, separators=(",", ":")).encode()
  text += b" " * (-len(text) % 4)
  body = struct.pack("<I", len(text)) + b"JSON" + text + data[20 + size :]
  open(path, "wb").write(b"glTF" + struct.pack("<II", 2, 12 + len(body)) + body)

examples:
  blender-cli inspect crate.blend
  blender-cli inspect tripo_raw.glb --json crate.json`

/** The arguments inspect takes, and what its help says of them. */
export const inspectArguments: CheckArguments = {
  summary: 'Summarise a .blend, .glb, .gltf, .fbx or .obj scene.',
  positionals: [{ name: 'file', help: 'the .blend or model file to read', file: true }],
  options: [
    { name: '--json', takes: 'one', metavar: 'OUT', help: 'also write the summary as JSON to OUT' },
  ],
  notes,
}
