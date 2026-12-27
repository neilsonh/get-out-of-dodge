import pytest

from make import Steps


class Job:
    def __init__(self, returncode):
        self.returncode = returncode

    def communicate(self):
        return "", "one bad item"


def test_a_town_goes_on_without_an_extra_that_failed(capsys):
    Steps().finish(("objects", Job(1)), ("build", Job(0)))
    told = capsys.readouterr()
    assert [line.split("s ")[1] for line in told.out.splitlines()] == ["objects", "build"]
    assert "objects failed" in told.err and "one bad item" in told.err


def test_a_town_stops_when_a_step_it_needs_fails():
    with pytest.raises(SystemExit, match="build failed"):
        Steps().finish(("build", Job(1)))
