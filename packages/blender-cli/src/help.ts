// What --help prints: blender-cli's own and each command's. It is the only guide an agent has to
// running Blender on a shared machine, so each command's rules sit with the command.

import { DEFAULT_WAIT_SECONDS, type HelpTopic } from './args.ts'
import { pythonDir } from './blender.ts'
import { checkHelp, checkLines, isCheck } from './checks.ts'
import { defaultGuiTimeoutS } from './gui.ts'

const overview = `usage: blender-cli [--json] [--timeout SECONDS] COMMAND

Runs Blender (5.1 or newer) for agents on a machine they share. Start every Blender through it,
never the blender binary: a process it didn't start holds no lease, so it takes what others claimed.

invoking it: bunx --no-install @benfeather/blender-cli COMMAND, from a project that has it
  (bun add -d @benfeather/blender-cli). Keep the scope: plain blender-cli on npm is someone else's
  package, which bunx fetches, or runs from its cache even with --no-install. "blender-cli" below
  stands for the whole command.

headless or live: headless is the default, and right for all code, reading a file (inspect, audit)
  and every picture of the model (sheet, or run --gpu with a render). A live GUI session (gui) is
  only for Blender's own interface (node, UV or animation editors, viewport overlays) and for the
  user's open Blender with its unsaved state, when they ask for it. A headless run reads what was
  last saved, and must not write a file the user has open.

sharing the machine: each run holds leases from pools it shares with every agent's blender-cli and
  godot-cli runs, queues until it has them all, and frees them as it exits:
    engine slot   one of the repository's (all its worktrees together)
    memory        a claim on the machine's engine memory. Blender is stopped with MEMORY_LIMIT past
                  BLENDER_CLI_MEMORY_GB (default 8; 0 is no cap)
    GPU           only for run --gpu, sheet and selftest: one of the card's few places
  blender-cli doctor shows each pool, who holds it and who waits. To keep the queue moving, ask for
  the GPU only to draw, and take every view and variant in one run.

drawn or long runs are jobs: job start puts the run in the queue and returns an ID at once, job wait
  ID waits up to ${DEFAULT_WAIT_SECONDS} s a call. A run that isn't a job gives up with RESOURCE_BUSY once its queue
  stands still for 90 s (ENGINE_RUNTIME_SLOT_WAIT sets it), and ends with the shell call it is in.

commands (each has its own --help):
  run           run a Python script in headless Blender, with the blendkit library importable
${checkLines().join('\n')}
  job           start a run or check as a job; wait for, list or cancel jobs
  doctor        Blender, the limits, who holds or waits for each pool, and the live GUI session
  gui           start, reuse or stop a live GUI Blender, and how to drive it

options, before the command:
  --json              print the result as JSON: {version, ok, operation, jobId, data, error}
  --timeout SECONDS   how long Blender may run, its time queued not counted (run: 3600; checks: 600
                      to 900); for gui, the whole wait for the session (${defaultGuiTimeoutS})
Exit status: 0 when the command succeeded, else 1, with "error CODE: message" on stderr.

limits: the machine's are in \${XDG_CONFIG_HOME:-~/.config}/engine-runtime/config.json, a JSON object
  the user sets and every run obeys; change none of them to get a run through.
    slots           engine slots a repository has (default half the cores)
    memoryBudgetGB  engine memory (default RAM less 4 GB; 0 turns admission off)
    gpuSlots        leave it unset: the default is sized to the card, and a lower value holds up
                    every queued run
  ENGINE_RUNTIME_SLOTS, ENGINE_RUNTIME_MEMORY_BUDGET_GB and ENGINE_RUNTIME_GPU_SLOTS override them;
  leave the last unset too. A run also waits for BLENDER_CLI_MEMORY_FLOOR_GB (default 4) of memory
  to be available.`

const run = `usage: blender-cli [--timeout SECONDS] run [--gpu] [--blend FILE] SCRIPT [-- ARGS]

Runs SCRIPT in headless Blender with factory settings, in the caller's folder.

  --gpu
      take a GPU lease: for a script that renders or bakes with EEVEE or Workbench, or with Cycles
      on the GPU. Cycles on the CPU, its default, needs none. A script that opens the GPU without
      it is told so in its result
  --blend FILE
      open FILE first. Nothing is saved unless the script saves it
  ARGS
      the script's, which it reads as sys.argv[sys.argv.index("--") + 1:]

A Python error, or an exit other than 0, fails BLENDER_FAILED. Output past 200,000 characters is cut
to its end; the log named after the run has it all. A one-off probe of bpy is a script run this way
too. --gpu inside a command that holds no GPU (a godot-cli render in software) fails
GPU_NOT_INHERITED. Numpy's thread pools are held to one thread: set OMP_NUM_THREADS to change that.

blendkit: the library for building and checking game assets, on every run's sys.path. The modules
carry their own documentation: read the one you need in
  ${pythonDir}/blendkit/
    scene       open, import, save; keep the untouched source; run operators safely; bounds
    normalize   one joined mesh at real size, front facing -Y, origin set, transforms applied
    repair      weld, clean, fix winding, unfold; never changes the shape
    reduce      decimate to a budget, or remesh to quads
    shapes      hard-surface parts: boxes, lathes, rods, tubes, panels
    uv          unwrap, pack, texel density, overlap
    bake        high to low: normal, colour, ORM
    materials   glTF-ready Principled materials and image nodes
    order       renumber a mesh so a rerun exports the same bytes
    export      write a GLB for Godot, re-import and compare it
    audit, render   what the audit and sheet commands run

examples:
  blender-cli run build_crate.py -- --out crate.glb
  blender-cli run --blend crate.blend fix.py
  blender-cli job start run --gpu turntable.py`

const job = `usage: blender-cli [--timeout SECONDS] job start COMMAND...
       blender-cli job wait ID [--timeout SECONDS]
       blender-cli job status [ID]
       blender-cli job cancel ID

A run that outlives the call that started it. Use it for every run that draws (run --gpu, sheet,
selftest) and any that may outlast your shell's limit.

  start COMMAND...
      run COMMAND (run or a check, with its arguments) as a job; prints its ID at once. The job
      keeps its place in the queue however long that takes. --timeout before job limits Blender's
      own time
  wait ID
      wait until the job settles, then print its result and exit as the run would have. It waits
      ${DEFAULT_WAIT_SECONDS} s, to fit a 10-minute shell call, so give the shell more than that, or pass a shorter
      --timeout. JOB_WAIT_TIMEOUT means the job still runs or queues, and says behind whom: wait
      again, never start it again
  status [ID]
      one job's state and result, or every job's state
  cancel ID
      stop the job and its Blender, or leave the queue. Cancel a job you no longer need

Jobs belong to the checkout they started in, under .tmp/blender-cli/jobs/: wait from there too.

examples:
  blender-cli job start sheet crate.glb review.png
  blender-cli --timeout 7200 job start run bake.py
  blender-cli job wait ID`

const doctor = `usage: blender-cli doctor [--port N]

Prints, as JSON, what a run here would get. It takes no lease and never waits.

  --port N
      the port to look for a live GUI session on (default 9876)

  blender, xvfb   their paths, or the commands that install a missing one on this OS (it installs
                  nothing). No Blender fails BLENDER_NOT_FOUND; Xvfb is only for gui, on Linux
  python          the folder of blendkit, whose modules document themselves
  memory          what is available now, and the limits of a run and of a GUI session
  slots, gpu, engineMemory
                  the three pools. "summary" says what is held and by whom, and how many wait;
                  "holders" and "waiting" give each one's checkout, command, job, pid and since
                  when; "source" says what set the size
  jobs            this checkout's unfinished jobs
  gui             whether a session answers on the port, its open file, whether blender-cli started
                  it ("owned"), and every session blender-cli started ("started")

When a run queues, read who is ahead here and wait. Another agent's run is not yours to stop.`

const gui = `usage: blender-cli [--timeout SECONDS] gui [--port N] [FILE]
       blender-cli gui stop [--port N]

A live GUI Blender with its MCP add-on listening, for what a headless run can't give: pictures of
Blender's own editors and window, and the user's open session. Anything else runs headless.

  FILE
      the .blend to open in a session it starts
  --port N
      the add-on's port (default 9876, where the user's own Blender listens). For a session of
      your own pass a port doctor's gui.started doesn't list: those are other agents'
  stop
      close the session blender-cli started on that port; it never closes another

gui returns once the add-on answers (--timeout, default ${defaultGuiTimeoutS} s, queueing included). A session already
on the port is reused as it is ("reused": true) and FILE is not opened, so its work is safe. Reused
and "owned": false, it is the user's: change only what they asked for. Reused and "owned": true, an
agent started it: unless that was you, take another port.

One it starts opens on a private display on Linux (Xvfb, drawn by the GPU), so nothing shows on the
desktop. Until it closes it holds an engine slot and BLENDER_CLI_GUI_MEMORY_GB (default 12) of the
engine memory, with no cap on what it uses, so stop yours as soon as you are done. When gui fails
DISPLAY_UNAVAILABLE or GUI_TIMEOUT, work headless.

driving it: the add-on runs Python sent to its port, and answers with the dict the code left in
"result". Save this as live.py, and run python3 live.py PORT CODE_FILE:

  import json, socket, sys
  code = open(sys.argv[2]).read()
  with socket.create_connection(("localhost", int(sys.argv[1])), timeout=300) as s:
      request = {"type": "execute", "code": code, "strict_json": False}
      s.sendall(json.dumps(request).encode() + b"\\0")
      answer = b""
      while b"\\0" not in answer and (part := s.recv(65536)):
          answer += part
  print(answer.split(b"\\0")[0].decode())

It prints {"status": "ok", "result", "stdout"} or {"status": "error", "message"}. A change of tab
shows only once its request has ended, so a picture of the node editor takes two CODE_FILEs:

  import bpy
  bpy.context.window.workspace = bpy.data.workspaces["Shading"]

  import bpy
  window = bpy.context.window
  area = next(a for a in window.screen.areas if a.ui_type == "ShaderNodeTree")
  with bpy.context.temp_override(window=window, area=area):
      bpy.ops.screen.screenshot_area(filepath="/tmp/nodes.png")

bpy.ops.screen.screenshot(filepath=...) takes the whole window. Other areas: VIEW_3D, UV,
DOPESHEET_EDITOR, GRAPH_EDITOR, GeometryNodeTree.

examples:
  blender-cli gui --port 9877 crate.blend
  blender-cli gui stop --port 9877`

const pages = { run, job, doctor, gui }

/**
 * What help prints: the named command's own page, else blender-cli's.
 * @param topic - The command.
 * @returns The text.
 */
export function helpText(topic?: HelpTopic): string {
  if (topic === undefined) return overview
  return isCheck(topic) ? checkHelp(topic) : pages[topic]
}
