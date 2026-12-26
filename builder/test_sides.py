import numpy as np

from sides import agree, corners, position, stretch

WALL = {"building": 0, "edge": 1, "start": (0, 0), "end": (20, 0), "length": 20, "out": (0, -1), "bottom": 0, "top": 5}


class Open:
    def open_at(self, *_):
        return True


def photo(east, north):
    return {"east": east, "north": north, "up": 2, "kind": "spherical", "around": True, "lens": None, "compass": 0, "rotation": None, "size": (8000, 4000), "url": "x"}


def textured(seed):
    rng = np.random.default_rng(seed)
    return np.kron(rng.integers(0, 255, (13, 40, 3)), np.ones((10, 10, 1))).astype("f4")


def test_only_walls_around_a_corner_can_line_up_a_side():
    near = {(0, 0): {"out": (1, 0)}, (0, 2): {"out": (0, -1)}}
    assert [far for far, _ in corners(WALL, near, 4)] == [False]


def test_a_photo_past_either_end_is_measured_from_that_corner():
    assert position(WALL, photo(-3, -5), False) == (3, 5)
    assert position(WALL, photo(24, -5), True) == (4, 5)


def test_a_photo_behind_the_wall_covers_none_of_it():
    assert stretch(WALL, photo(-3, 5), Open(), False) == 0
    assert 0 < stretch(WALL, photo(-3, -3), Open(), False) < 1


def test_one_photo_or_two_from_the_same_spot_are_not_enough():
    flat = textured(1)
    assert not agree([(1, photo(0, 0), flat)], WALL, False)
    assert not agree([(1, photo(0, 0), flat), (1, photo(1, 0), flat)], WALL, False)


def test_two_spots_must_put_the_wall_in_the_same_place():
    flat = textured(2)
    assert agree([(1, photo(0, 0), flat), (1, photo(5, 0), flat)], WALL, False)
    assert not agree([(1, photo(0, 0), flat), (1, photo(5, 0), np.roll(flat, 30, axis=1))], WALL, False)
