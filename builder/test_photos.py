import numpy as np

from photos import disagrees, guesswork


def test_a_roof_that_cannot_be_read_is_not_a_mismatch():
    assert disagrees(1.2)
    assert not disagrees(np.inf) and not disagrees(0.1)


def test_a_small_wall_seen_from_far_away_is_guesswork():
    small = {"start": (0, 0), "end": (5, 0), "length": 5}
    large = {"start": (0, 0), "end": (25, 0), "length": 25}
    far, near = {"east": 2, "north": 40}, {"east": 2, "north": 12}
    assert guesswork(small, far)
    assert not guesswork(small, near)
    assert not guesswork(large, far)
