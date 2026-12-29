import ctypes
import os
import subprocess
import sys
import time
from pathlib import Path

from crew import LIVES, MINDS, Crew

CHILD = "import os; print(os.getpriority(os.PRIO_DARWIN_PROCESS, 0) if hasattr(os, 'PRIO_DARWIN_BG') else 1)"


def painter():
    return {"double": lambda desk, number: desk.ask("twice", number), "many": lambda desk, count: desk.many("twice", [(number,) for number in range(count)]), "burn": lambda desk: desk.ask("die"), "loop": lambda desk: desk.ask("stuck"), "trip": lambda desk: 1 / 0}


def minds():
    return {"twice": lambda number: 2 * number, "die": first(crash), "stuck": first(spin)}


def crash():
    os.abort() if os.name == "nt" else ctypes.string_at(0)


def counted():
    with open(os.environ["CREW_LOADS"], "a") as file:
        file.write(".")
    return minds()


def spin():
    while True:
        pass


def first(trouble):
    def answer():
        mark = Path(os.environ["CREW_TEST"])
        if not mark.exists():
            mark.touch()
            trouble()
        return "alive"

    return answer


def drain(crew):
    found = {}
    while crew.busy:
        for name, key, content in crew.answers():
            found[name, key] = content
    return found


def test_a_crew_shares_one_mind_and_survives_its_death(tmp_path, monkeypatch):
    monkeypatch.setenv("CREW_TEST", str(tmp_path / "died"))
    crew = Crew(painter, (), {"hands": (2, 2)}, minds)
    for key in range(3):
        crew.give("hands", "double", (key,), key)
    crew.give("hands", "many", (6,), "many")
    assert drain(crew) == {("double", 0): 0, ("double", 1): 2, ("double", 2): 4, ("many", "many"): [0, 2, 4, 6, 8, 10]}
    crew.give("hands", "burn", (), "burn")
    crew.give("hands", "double", (21,), "after")
    crew.give("hands", "trip", (), "trip")
    assert drain(crew) == {("burn", "burn"): "alive", ("double", "after"): 42, ("trip", "trip"): None}
    crew.leave()


def slowly():
    order = []
    return {"label": lambda number: time.sleep(0.05) or order.append(number), "near": lambda: list(order)}


def helper():
    return {"labels": lambda desk, first: desk.many("label", [(number,) for number in range(first, first + 4)]) and None, "near": lambda desk: desk.ask("near")}


def test_painters_are_served_before_the_labels_others_wait_for(tmp_path):
    crew = Crew(helper, (), {"hands": (1, 5)}, slowly)
    crew.give("hands", "near", (), "ready")
    assert drain(crew) == {("near", "ready"): []}
    for first in (0, 4, 8, 12):
        crew.give("hands", "labels", (first,), first)
    time.sleep(0.1)
    crew.give("hands", "near", (), "soon")
    assert len(drain(crew)["near", "soon"]) == 4
    crew.leave()


def loaded(file, count):
    until = time.monotonic() + 20
    while time.monotonic() < until and len(file.read_text()) < count:
        time.sleep(0.05)
    return len(file.read_text())


def test_a_spare_mind_waits_unless_the_game_is_running(tmp_path, monkeypatch):
    monkeypatch.setenv("CREW_TEST", str(tmp_path / "died"))
    for quiet, minds_loaded in ((False, [MINDS + 1, MINDS + 2]), (True, [1, 2])):
        loads = tmp_path / f"loads-{quiet}"
        monkeypatch.setenv("CREW_LOADS", str(loads))
        (tmp_path / "died").unlink(missing_ok=True)
        crew = Crew(painter, (), {"hands": (1, 1)}, counted, quiet)
        for count, (name, given) in zip(minds_loaded, (("double", (4,)), ("burn", ()))):
            crew.give("hands", name, given, name)
            assert drain(crew) == {(name, name): 8 if given else "alive"}
            assert loaded(loads, count) == count
        crew.leave()


def test_a_mind_that_gets_stuck_is_replaced(tmp_path, monkeypatch):
    monkeypatch.setenv("CREW_TEST", str(tmp_path / "stuck"))
    monkeypatch.setattr("crew.PATIENCE", 1)
    crew = Crew(painter, (), {"hands": (1, 1)}, minds)
    crew.give("hands", "loop", (), "loop")
    assert drain(crew) == {("loop", "loop"): "alive"}
    crew.leave()


def test_a_long_job_outlives_any_number_of_rare_deaths(tmp_path, monkeypatch):
    mark = tmp_path / "died"
    monkeypatch.setenv("CREW_TEST", str(mark))
    crew = Crew(painter, (), {"hands": (1, 1)}, minds)
    for _ in range(LIVES + 1):
        mark.unlink(missing_ok=True)
        crew.give("hands", "burn", (), "burn")
        assert drain(crew) == {("burn", "burn"): "alive"}
    crew.leave()


def test_someone_who_steps_aside_gives_way_to_the_game():
    told = subprocess.run([sys.executable, "-c", f"import crew; crew.step_aside(); {CHILD}"], cwd=Path(__file__).parent, capture_output=True, text=True, check=True).stdout
    assert int(told) == 1
