import numpy as np

from sides import agree, corners, outdoors, position, shared_tone, stretch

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


def test_a_short_jog_at_the_corner_is_skipped():
    assert [front["edge"] for _, front in corners(WALL, {(0, 3): {"out": (1, 0), "edge": 3}}, 5)] == [3]


def test_a_color_needs_two_spots_that_agree():
    shade = lambda *color: (np.array(color), np.array(color), 0.05)
    assert shared_tone([((0, 0), shade(120, 100, 80))]) is None
    assert shared_tone([((0, 0), shade(120, 100, 80)), ((5, 0), shade(40, 60, 90))]) is None
    assert shared_tone([((0, 0), shade(120, 100, 80)), ((5, 0), shade(124, 102, 80))]) == ("#7a6550", 0.05)


def test_leaves_and_sky_are_not_wall_colors():
    assert outdoors((190, 176, 88)) and outdoors((30, 138, 255))
    assert not any(outdoors(color) for color in ((139, 98, 79), (186, 181, 152), (161, 171, 158), (174, 120, 93)))
