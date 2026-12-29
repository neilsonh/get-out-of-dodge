import numpy as np
from scipy.ndimage import generic_filter

from middles import middles


def patchy(holes):
    rng = np.random.default_rng(4)
    heights = rng.uniform(2, 30, (24, 31)).astype("f4")
    heights[rng.random(heights.shape) < holes] = np.nan
    return heights


def slowly(near, least):
    return np.nanmedian(near) if np.isfinite(near).sum() >= least else np.nan


def test_each_cell_takes_the_middle_of_the_heights_around_it():
    for holes in (0, 0.3, 0.8):
        for least in (1, 3):
            heights = patchy(holes)
            assert np.array_equal(middles(heights, least), generic_filter(heights, slowly, size=3, mode="nearest", extra_arguments=(least,)), equal_nan=True)


def test_a_patch_without_heights_stays_empty():
    assert np.isnan(middles(np.full((3, 4), np.nan, "f4"))).all()
