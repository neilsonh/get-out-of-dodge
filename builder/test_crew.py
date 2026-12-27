import ctypes
import os

from crew import Crew


def painter():
    return {"double": lambda desk, number: desk.ask("twice", number), "many": lambda desk, count: desk.many("twice", [(number,) for number in range(count)]), "burn": lambda desk: desk.ask("die"), "trip": lambda desk: 1 / 0}


def minds():
    return {"twice": lambda asked: [2 * number for (number,) in asked], "die": die}


def die(asked):
    if os.path.exists(os.environ["CREW_TEST"]):
        return ["alive" for _ in asked]
    open(os.environ["CREW_TEST"], "w").close()
    ctypes.string_at(0)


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
