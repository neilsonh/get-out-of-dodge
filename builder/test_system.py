import ctypes
import os
import subprocess
import sys
import time
from pathlib import Path

import pytest

from system import WINDOWS, Limits

HERE = Path(__file__).parent
SLEEPER = "import subprocess, sys; print(subprocess.Popen([sys.executable, '-c', 'import time; time.sleep(60)'], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL).pid, flush=True)"
BUILD = f"import system, time; system.WATCH = 0.05; system.together(); {SLEEPER}; time.sleep(0.2)"
OWNER = "import subprocess, sys; build = subprocess.Popen([sys.executable, '-c', sys.argv[1]], stdout=subprocess.PIPE, start_new_session=True, text=True); print(build.stdout.readline(), flush=True)"


def run(code, *given):
    return subprocess.run([sys.executable, "-c", code, *given], cwd=HERE, capture_output=True, text=True)


def alive(process):
    if WINDOWS:
        return str(process) in subprocess.run(["tasklist", "/fi", f"pid eq {process}"], capture_output=True, text=True).stdout
    try:
        os.kill(process, 0)
    except ProcessLookupError:
        return False
    return True


def ends(process):
    until = time.monotonic() + 5
    while alive(process) and time.monotonic() < until:
        time.sleep(0.05)
    return not alive(process)


def test_work_that_takes_too_long_ends_its_process():
    assert run("import system; print(system.limited(5, lambda one: one + 1, 1), flush=True); system.limited(0.2, exec, 'while True: pass'); print('never')").stdout == "2\n"


def test_work_that_ends_in_time_is_not_ended_later():
    assert run("import system, time; system.limited(0.2, int); time.sleep(0.5); print('alive')").stdout == "alive\n"


def test_a_crash_shows_nothing_to_the_player():
    done = run("import system, ctypes, os; system.end_quietly(); os.abort()")
    assert done.returncode
    assert not done.stderr


def test_a_build_ends_with_the_game_that_asked_for_it():
    held = BUILD.replace("time.sleep(0.2)", "time.sleep(60)")
    assert ends(int(run(OWNER, held).stdout))


def test_a_build_started_by_hand_is_not_tied_to_its_terminal():
    assert run("import system, threading; system.together(); print(threading.active_count())").stdout == ("2\n" if WINDOWS else "1\n")


@pytest.mark.skipif(not WINDOWS, reason="only Windows ends a group this way")
def test_nothing_a_build_started_outlives_it():
    assert ends(int(run(BUILD).stdout))


@pytest.mark.skipif(ctypes.sizeof(ctypes.c_void_p) != 8, reason="sized for 64-bit")
def test_the_limits_have_the_size_windows_expects():
    assert ctypes.sizeof(Limits) == 144
