import numpy as np

from align import CUT, STEPS, Roofline, agreed, surface
from camera import Camera
from drift import SIDE, lowest

WALL = {"start": (0, 10), "end": (12, 10), "length": 12, "out": (0, -1)}
OUTLINE = [[0, 6], [5, 6], [6, 8], [12, 8]]
SIZE = 900


def camera_at(move):
    return Camera((6 + move[0], move[1], 2), "perspective", [0.5, 0, 0], 0)


def photo(camera, raised=0):
    rows, columns = np.mgrid[0:SIZE, 0:SIZE]
    x = (columns - SIZE / 2) / (0.5 * SIZE)
    y = (rows - SIZE / 2) / (0.5 * SIZE)
    away = 10 - camera.position[1]
    east = camera.position[0] + x * away
    up = camera.position[2] - y * away
    roof = np.interp(east, [0, 5, 6, 12], [6, 6, 8, 8]) + raised
    wall = (east > 0) & (east < 12) & (up < roof)
    image = np.zeros((SIZE, SIZE, 3), "uint8")
    image[:] = (120, 170, 235)
    image[wall] = (150, 90, 70)
    return image


def test_a_roofline_that_matches_has_no_rise_and_no_miss():
    rise, miss = Roofline(photo(camera_at((0, 0))), WALL, OUTLINE).lean(camera_at((0, 0)))
    assert abs(rise) < 0.2 and miss < 0.25


def test_a_photo_that_sits_too_high_reports_how_much():
    rise, miss = Roofline(photo(camera_at((0, 0)), 0.5), WALL, OUTLINE).lean(camera_at((0, 0)))
    assert abs(rise - 0.5) < 0.2 and miss < 0.25


def test_a_photo_without_sky_above_the_wall_says_nothing():
    line = Roofline(np.full((SIZE, SIZE, 3), 90, "uint8"), WALL, OUTLINE)
    assert line.lean(camera_at((0, 0))) == (0.0, np.inf)
    assert line.slack(camera_at((0, 0))) == CUT


def test_only_a_building_can_make_a_roofline():
    picture = photo(camera_at((0, 0)))
    half = SIZE // 2 + 1
    assert Roofline(picture, WALL, OUTLINE, np.ones((half, half), bool)).lean(camera_at((0, 0)))[1] < 0.25
    assert Roofline(picture, WALL, OUTLINE, np.zeros((half, half), bool)).lean(camera_at((0, 0)))[1] == np.inf


def test_a_misplaced_camera_is_pulled_back():
    costs, weight = surface([Roofline(photo(camera_at((1.5, 2))), WALL, OUTLINE)], (6, 0), camera_at)
    move = lowest((costs / weight + 0.004 * (np.array(STEPS) ** 2).sum(axis=1)).reshape(SIDE, SIDE))
    assert abs(move[0] - 1.5) < 0.7 and abs(move[1] - 2) < 1.1


def test_a_wall_seen_edge_on_does_not_count():
    line = Roofline(photo(camera_at((0, 0))), WALL, OUTLINE)
    assert line.worth((6, 0)) > line.worth((30, 5)) > 0
    assert line.worth((6, 20)) == 0


def test_two_photos_from_different_spots_correct_a_roofline():
    seen = np.r_[np.full(25, 5.0), np.full(35, 7.0)]
    line = agreed([((0, 0), seen), ((8, 0), seen + 0.1)])
    assert [up for _, up in line] == [5.05, 5.05, 7.05, 7.05]
    assert line[0][0] == 0 and 11.8 < line[-1][0] < 12


def test_one_spot_or_two_that_disagree_correct_nothing():
    seen = np.full(60, 5.0)
    assert agreed([((0, 0), seen)]) is None
    assert agreed([((0, 0), seen), ((1, 0), seen)]) is None
    assert agreed([((0, 0), seen), ((8, 0), seen + 1)]) is None
    assert agreed([((0, 0), seen), ((8, 0), np.where(np.arange(60) < 30, seen, np.nan))]) is None
