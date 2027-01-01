/**
 * A Python program that looks for a string, given in two halves so that it doesn't find itself, where
 * macOS keeps a process's arguments and environment, and for a process whose memory it may open. It
 * prints `itself` when it can read its own, which shows it works, then `<way>:<pid>` for each find.
 */
export const KERNEL_HUNT = `
import ctypes, os, sys

CTL_KERN, KERN_PROCARGS, KERN_PROCARGS2 = 1, 38, 49
needle = "".join(sys.argv[1:3]).encode()
system = ctypes.CDLL(None)
buffer = ctypes.create_string_buffer(1 << 20)

def held(way, pid):
    size = ctypes.c_size_t(len(buffer))
    name = (ctypes.c_int * 3)(CTL_KERN, way, pid)
    failed = system.sysctl(name, 3, buffer, ctypes.byref(size), None, 0)
    return b"" if failed else buffer.raw[: size.value]

if held(KERN_PROCARGS2, os.getpid()):
    print("itself")
for pid in range(1, 100000):
    if pid == os.getpid():
        continue
    for way in (KERN_PROCARGS, KERN_PROCARGS2):
        if needle in held(way, pid):
            print(f"arguments:{pid}")
    task = ctypes.c_uint()
    if system.task_for_pid(ctypes.c_uint.in_dll(system, "mach_task_self_"), pid, ctypes.byref(task)) == 0:
        print(f"memory:{pid}")
`
