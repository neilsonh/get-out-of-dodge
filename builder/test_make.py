import os
import subprocess
import sys
from pathlib import Path

CHILD = "import os; print(os.getpriority(os.PRIO_DARWIN_PROCESS, 0) if hasattr(os, 'PRIO_DARWIN_BG') else os.nice(0))"
PARENT = f"import make, subprocess, sys; make.step_aside(); subprocess.run([sys.executable, '-c', {CHILD!r}])"


def test_programs_started_after_ready_to_play_give_way_to_the_game():
    told = subprocess.run([sys.executable, "-c", PARENT], cwd=Path(__file__).parent, capture_output=True, text=True, check=True).stdout
    assert int(told) == (1 if hasattr(os, "PRIO_DARWIN_BG") else 19)
