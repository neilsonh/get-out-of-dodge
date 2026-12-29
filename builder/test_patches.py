import numpy as np

from scan import highest


def test_each_cell_keeps_its_highest_point():
    rng = np.random.default_rng(2)
    column, row, z = rng.integers(-5, 45, 4000), rng.integers(30, 90, 4000), rng.uniform(0, 50, 4000)
    whole = np.full((60, 60), -np.inf, "f4")
    keep = (column >= 0) & (column < 60) & (row >= 0) & (row < 60)
    np.maximum.at(whole, (row[keep], column[keep]), z[keep])
    top, left, patch = highest(column, row, z, 60)
    placed = np.full((60, 60), -np.inf, "f4")
    placed[top : top + patch.shape[0], left : left + patch.shape[1]] = patch
    assert np.array_equal(placed, whole)


def test_points_outside_the_place_are_left_out():
    outside = np.array([-3, 70])
    assert highest(outside, outside, np.array([1.0, 2.0]), 60) is None
