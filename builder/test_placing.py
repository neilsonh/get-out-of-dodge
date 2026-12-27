import numpy as np

from camera import Camera
from finder import BUILDING, SKY
from placing import DENSITY, PAD, costs, ends, nudge, pick, read

WALL = {"start": (0, 0), "end": (20, 0), "length": 20, "out": (0, -1), "bottom": 0, "top": 6}


def scene(first, last):
    kinds = np.full((15 * DENSITY, (20 + 2 * PAD) * DENSITY), SKY)
    kinds[9 * DENSITY :, round((first + PAD) * DENSITY) : round((last + PAD) * DENSITY)] = BUILDING
    picture = np.full((*kinds.shape, 3), 120, "uint8")
    return read(picture, np.zeros(kinds.shape, bool), kinds, 15)


def test_a_camera_that_has_not_moved_sees_the_wall_where_it_is():
    left, right, possible = ends(10, 12, 20, [(0, 0)])
    assert (left[0], right[0], possible[0]) == (0, 20, True)


def test_a_wall_that_shows_up_small_is_further_away():
    move, worth = pick([costs(scene(2, 18), WALL, Camera((10, -12, 2), "perspective", [], 0))])
    assert move[0] > 1 and abs(move[1]) <= 0.5 and worth > 0.2


def test_a_wall_in_the_right_place_stays():
    move, _ = pick([costs(scene(0, 20), WALL, Camera((10, -12, 2), "perspective", [], 0))])
    assert not move.any()


def test_photos_that_disagree_move_nothing():
    camera = Camera((10, -12, 2), "perspective", [], 0)
    left, right = costs(scene(-3, 17), WALL, camera), costs(scene(3, 23), WALL, camera)
    assert nudge([left, right, left, right]) is None
    assert nudge([left, left, left, left]) is not None
    assert nudge([left]) is None


def test_a_bent_lens_does_not_fold_the_edges_back():
    camera = Camera((0, 0, 0), "perspective", [0.74, 0.04, -0.05], 0)
    x, _ = camera.pixels([[0, 5, 0], [40, 5, 0]], 2000, 1500)
    assert np.isfinite(x[0]) and not np.isfinite(x[1])
