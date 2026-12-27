import numpy as np

from drift import Drift, lowest
from skyline import SIDE, STEPS


def bowl(east, north):
    return ((STEPS - (east, north)) ** 2).sum(axis=1)


def photo(east, trip="a"):
    return {"east": east, "north": 0, "trip": trip}


def test_the_bottom_is_found_between_steps():
    assert np.allclose(lowest(bowl(1.3, -2.2).reshape(SIDE, SIDE)), (1.3, -2.2), atol=0.05)


def test_a_photo_takes_the_shift_of_its_neighbours_on_the_same_drive():
    drift = Drift()
    drift.learn(photo(0), bowl(2, 1))
    drift.learn(photo(10), bowl(2, 1))
    drift.learn(photo(5, "b"), bowl(-3, -3))
    assert np.allclose(drift.of(photo(5)), (2, 1), atol=0.2)
    assert np.allclose(drift.of(photo(5, "c")), 0)


def test_photos_further_along_the_drive_say_little():
    drift = Drift()
    drift.learn(photo(0), bowl(2, 1))
    drift.learn(photo(80), bowl(-4, 0))
    assert np.allclose(drift.of(photo(0)), (2, 1), atol=0.2) and np.allclose(drift.of(photo(80)), (-4, 0), atol=0.3)


def test_what_was_learned_is_kept(tmp_path):
    first = Drift(tmp_path / "drift.npz")
    first.learn(photo(0), bowl(2, 1))
    first.save()
    again = Drift(tmp_path / "drift.npz")
    assert len(again.spots) == 1 and np.allclose(again.of(photo(0)), first.of(photo(0)))
