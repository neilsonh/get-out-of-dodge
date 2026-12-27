import numpy as np

from align import STEPS
from drift import ENOUGH, Drift, lowest

GRID = np.array(STEPS, float)


def bowl(east, north):
    return ((GRID - (east, north)) ** 2).sum(axis=1) * 0.05


def photo(east, trip="a"):
    return {"east": east, "north": 0, "trip": trip}


def test_the_bottom_is_found_between_steps():
    assert np.allclose(lowest(bowl(1.3, -2.2).reshape(9, 9)), (1.3, -2.2), atol=0.05)


def test_a_photo_takes_the_shift_of_its_neighbours_on_the_same_drive():
    drift = Drift()
    drift.learn(photo(0), (bowl(2, 1), 1))
    drift.learn(photo(10), (bowl(2, 1), 1))
    drift.learn(photo(5, "b"), (bowl(-3, -3), 1))
    assert np.allclose(drift.of(photo(5)), (2, 1), atol=0.8)
    assert np.allclose(Drift().of(photo(5)), 0)


def test_a_photo_that_measured_nothing_teaches_nothing():
    drift = Drift()
    drift.learn(photo(0), (bowl(2, 1), 0))
    assert len(drift) == 0


def test_a_drive_is_sure_once_enough_photos_nearby_agree():
    drift = Drift()
    for east in range(ENOUGH):
        assert not drift.sure(photo(0))
        drift.learn(photo(east), (bowl(1, 1), 1))
    assert drift.sure(photo(0))
    assert not drift.sure(photo(0, "b")) and not drift.sure(photo(900))


def test_what_was_learned_is_kept(tmp_path):
    first = Drift(tmp_path / "drift.npz")
    first.learn(photo(0), (bowl(2, 1), 1))
    first.save()
    again = Drift(tmp_path / "drift.npz")
    assert len(again) == 1 and np.allclose(again.of(photo(0)), first.of(photo(0)))
