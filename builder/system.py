import ctypes
import faulthandler
import os
import signal
import sys
import time
from threading import Thread

WINDOWS = sys.platform == "win32"
BELOW_NORMAL, IDLE = 0x4000, 0x40
NO_CRASH_BOX = 0x1 | 0x2 | 0x8000
ENDS_WITH_ITS_OWNER, LIMITS = 0x2000, 9
MAY_WAIT, FOREVER = 0x100000, 0xFFFFFFFF
WATCH = 1
NOWHERE = open(os.devnull, "w")
held = []


class Limits(ctypes.Structure):
    _fields_ = [
        ("process_time", ctypes.c_int64),
        ("job_time", ctypes.c_int64),
        ("flags", ctypes.c_uint32),
        ("least_memory", ctypes.c_size_t),
        ("most_memory", ctypes.c_size_t),
        ("processes", ctypes.c_uint32),
        ("affinity", ctypes.c_size_t),
        ("priority", ctypes.c_uint32),
        ("scheduling", ctypes.c_uint32),
        ("traffic", ctypes.c_uint64 * 6),
        ("process_memory", ctypes.c_size_t),
        ("job_memory", ctypes.c_size_t),
        ("process_peak", ctypes.c_size_t),
        ("job_peak", ctypes.c_size_t),
    ]


def kernel():
    system = ctypes.WinDLL("kernel32", use_last_error=True)
    handle, number, yes = ctypes.c_void_p, ctypes.c_uint32, ctypes.c_int
    for name, answer, given in (
        ("GetCurrentProcess", handle, ()),
        ("SetPriorityClass", yes, (handle, number)),
        ("SetErrorMode", number, (number,)),
        ("CreateJobObjectW", handle, (handle, ctypes.c_wchar_p)),
        ("SetInformationJobObject", yes, (handle, yes, handle, number)),
        ("AssignProcessToJobObject", yes, (handle, handle)),
        ("OpenProcess", handle, (number, yes, number)),
        ("WaitForSingleObject", number, (handle, number)),
    ):
        call = getattr(system, name)
        call.restype, call.argtypes = answer, given
    return system


def calm(steps):
    if WINDOWS:
        kernel().SetPriorityClass(kernel().GetCurrentProcess(), BELOW_NORMAL)
    else:
        os.nice(steps)


def step_aside():
    if WINDOWS:
        kernel().SetPriorityClass(kernel().GetCurrentProcess(), IDLE)
    elif hasattr(os, "PRIO_DARWIN_BG"):
        os.setpriority(os.PRIO_DARWIN_PROCESS, 0, os.PRIO_DARWIN_BG)


def end_quietly():
    if WINDOWS:
        kernel().SetErrorMode(NO_CRASH_BOX)
        return
    system = ctypes.CDLL(None)
    system.signal.argtypes = ctypes.c_int, ctypes.c_void_p
    for fault in (signal.SIGSEGV, signal.SIGBUS, signal.SIGABRT):
        system.signal(fault, ctypes.cast(system._exit, ctypes.c_void_p))


def limited(seconds, work, *given):
    faulthandler.dump_traceback_later(seconds, exit=True, file=NOWHERE)
    try:
        return work(*given)
    finally:
        faulthandler.cancel_dump_traceback_later()


def bind():
    system, limits = kernel(), Limits(flags=ENDS_WITH_ITS_OWNER)
    job = system.CreateJobObjectW(None, None)
    system.SetInformationJobObject(job, LIMITS, ctypes.byref(limits), ctypes.sizeof(limits))
    system.AssignProcessToJobObject(job, system.GetCurrentProcess())
    held.append(job)


def outlive(parent):
    if WINDOWS:
        kernel().WaitForSingleObject(parent, FOREVER)
        os._exit(1)
    while os.getppid() == parent:
        time.sleep(WATCH)
    os.killpg(0, signal.SIGKILL)


def together():
    if WINDOWS:
        bind()
        parent = kernel().OpenProcess(MAY_WAIT, False, os.getppid())
    else:
        parent = os.getppid() if os.getpgrp() == os.getpid() else None
    if parent:
        Thread(target=outlive, args=(parent,), daemon=True).start()
