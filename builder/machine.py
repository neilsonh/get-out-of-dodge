import ctypes
import os
import sys

GIGABYTE = 2**30
ELSEWHERE, LEAST = 10, 2.5
PLENTY = 12
SPARED = 2


class Memory(ctypes.Structure):
    _fields_ = [("size", ctypes.c_uint32), ("load", ctypes.c_uint32), *((name, ctypes.c_uint64) for name in ("total", "free", "all_page", "free_page", "all_space", "free_space", "extra"))]


def memory():
    if told := os.environ.get("DODGE_MEMORY"):
        return float(told)
    if sys.platform == "win32":
        found = Memory(size=ctypes.sizeof(Memory))
        ctypes.WinDLL("kernel32").GlobalMemoryStatusEx(ctypes.byref(found))
        return found.total / GIGABYTE
    return os.sysconf("SC_PAGE_SIZE") * os.sysconf("SC_PHYS_PAGES") / GIGABYTE


def room():
    return max(LEAST, memory() - ELSEWHERE)


def plenty():
    return room() >= PLENTY


def team(most, each, taken=0.0):
    return max(1, min(most, (os.cpu_count() or 1) - SPARED, int((room() - taken) / each)))


def plain():
    return os.environ.get("DODGE_CHIP") == "cpu" or sys.platform != "darwin"


def threads(quiet=False):
    return max(1, (os.cpu_count() or 1) * (2 if quiet else 4) // 7)


def chip():
    import torch

    return "cpu" if plain() or not torch.backends.mps.is_available() else "mps"
