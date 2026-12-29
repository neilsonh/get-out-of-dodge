import re
import time
from pathlib import Path

import pytest

import make
from make import OPTIONAL, Step, Steps, planned

SCRIPT = """
import sys, time
from pathlib import Path
log = Path(__file__).with_name("log")
name, *rest = sys.argv[1:]
if "--wait" in rest:
    log.open("a").write(f"{name} warm\\n")
    if not sys.stdin.readline():
        sys.exit()
    log.open("a").write(f"{name} go\\n")
    sys.stdin.read()
if "slow" in rest:
    time.sleep(0.4)
if "counting" in rest:
    print("0.4s 12 walls\\ndone 3 of 9\\ndone 9 of 9", flush=True)
if "stuck" in rest:
    time.sleep(30)
if "bad" in rest:
    print("one bad item", file=sys.stderr)
    sys.exit(1)
log.open("a").write(f"{name}\\n")
"""


@pytest.fixture
def ran(tmp_path, monkeypatch):
    (tmp_path / "work.py").write_text(SCRIPT)
    monkeypatch.setattr(make, "HERE", tmp_path)

    def run(plan, then={}):
        Steps().run({label: Step("work", (label, *options), after, *held) for label, (options, after, *held) in plan.items()}, then)
        return (tmp_path / "log").read_text().splitlines()

    return run


def test_a_town_goes_on_without_an_extra_that_failed(ran, capsys):
    assert ran({"objects": (("bad",), (), ()), "street": ((), ("objects",), ())}) == ["street"]
    told = capsys.readouterr()
    assert [line.split("s ")[1] for line in told.out.splitlines()] == ["objects", "street"]
    assert "objects failed" in told.err and "one bad item" in told.err


def test_a_town_stops_when_a_step_it_needs_fails(ran):
    with pytest.raises(SystemExit, match="build failed"):
        ran({"build": (("bad",), (), ()), "street": ((), ("build",), ())})


def test_a_held_step_warms_up_early_and_works_until_it_is_the_last_one(ran):
    done = []
    order = ran({"depth": (("slow",), (), ()), "sweep": (("--wait",), (), ("depth",)), "street": (("slow",), ("depth",), ()), "distant": ((), ("sweep",), ())}, {"depth": lambda: done.append("depth")})
    assert order == ["sweep warm", "depth", "sweep go", "street", "sweep", "distant"] and done == ["depth"]


def test_a_held_step_that_broke_early_does_not_stop_the_town(ran):
    assert ran({"depth": (("slow",), (), ()), "sweep": (("bad",), (), ("depth",))}) == ["depth"]


def test_an_extra_that_takes_too_long_is_cut_short(ran, capsys):
    began = time.time()
    plan = {"landmarks": (("stuck",), (), (), 0.5), "sweep": (("--wait", "stuck"), (), ("depth",), 0.5), "depth": ((), (), ()), "distant": ((), ("landmarks", "sweep"), ())}
    assert ran(plan)[-1] == "distant" and time.time() - began < 10
    told = capsys.readouterr()
    assert told.err.count("took too long") == 2 and len(told.out.splitlines()) == 4


def test_every_step_comes_after_steps_of_the_plan():
    plan, done = planned("x", -100, 40), set()
    assert set(OPTIONAL) <= plan.keys()
    while ready := {label for label, step in plan.items() if label not in done and done.issuperset((*step.after, *step.held))}:
        done |= ready
    assert done == plan.keys()


def test_the_loading_bar_knows_every_step_and_what_it_waits_for():
    source = (Path(__file__).parent.parent / "game" / "src" / "places.ts").read_text()
    rows = re.findall(r"^  '?([\w ]+)'?: \[\d+, '[^']+'((?:, '[^']+')*)\],$", source, re.MULTILINE)
    known = {step: set(re.findall(r"'([^']+)'", needs)) for step, needs in rows}
    assert known == {step: {*wanted.after, *wanted.held} for step, wanted in planned("x", -100, 40).items()}


def test_the_storefronts_done_so_far_are_told(ran, capsys):
    ran({"sweep": (("counting",), (), (), 0, True)})
    assert [line.split("s ")[1] for line in capsys.readouterr().out.splitlines()] == ["sweep 3 of 9", "sweep 9 of 9", "sweep"]


def test_a_computer_without_a_fast_chip_paints_the_first_street_only(monkeypatch):
    for chip, options in (("cpu", ("--radius", make.STREET)), ("", ("--reach", make.PAINTED))):
        monkeypatch.setattr(make, "plain", lambda: chip == "cpu")
        assert planned("x", -100, 40)["sweep"].options[1:3] == options
