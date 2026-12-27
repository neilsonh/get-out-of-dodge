import ctypes
import os
import subprocess
import sys
from pathlib import Path

from crew import LIVES, Crew

CHILD = "import os; print(os.getpriority(os.PRIO_DARWIN_PROCESS, 0) if hasattr(os, 'PRIO_DARWIN_BG') else 1)"


def painter():
    return {"double": lambda desk, number: desk.ask("twice", number), "many": lambda desk, count: desk.many("twice", [(number,) for number in range(count)]), "burn": lambda desk: desk.ask("die"), "loop": lambda desk: desk.ask("stuck"), "trip": lambda desk: 1 / 0}


def minds():
    return {"twice": lambda asked: [2 * number for (number,) in asked], "die": first(lambda: ctypes.string_at(0)), "stuck": first(spin)}


def spin():
    while True:
        pass


def first(trouble):
    def answer(asked):
        mark = Path(os.environ["CREW_TEST"])
        if not mark.exists():
            mark.touch()
            trouble()
        return ["alive" for _ in asked]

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
