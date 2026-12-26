import numpy as np

from align import Roofline, together
from camera import Camera

WALL = {"start": (0, 10), "end": (12, 10), "length": 12, "out": (0, -1)}
OUTLINE = [[0, 6], [5, 6], [6, 8], [12, 8]]
SIZE = 900


def camera_at(move):
    return Camera((6 + move[0], move[1], 2), "perspective", [0.5, 0, 0], 0)


def photo(camera):
    rows, columns = np.mgrid[0:SIZE, 0:SIZE]
    x = (columns - SIZE / 2) / (0.5 * SIZE)
    y = (rows - SIZE / 2) / (0.5 * SIZE)
    away = 10 - camera.position[1]
    east = camera.position[0] + x * away
    up = camera.position[2] - y * away
    roof = np.interp(east, [0, 5, 6, 12], [6, 6, 8, 8])
    wall = (east > 0) & (east < 12) & (up < roof)
    image = np.zeros((SIZE, SIZE, 3), "uint8")
    image[:] = (120, 170, 235)
    image[wall] = (150, 90, 70)
    return image


def test_true_position_matches_the_roofline():
    line = Roofline(photo(camera_at((0, 0))), WALL, OUTLINE)
    assert line.miss(camera_at((0, 0))) < 0.25


def test_misplaced_camera_is_moved_back():
    line = Roofline(photo(camera_at((1.5, 2))), WALL, OUTLINE)
    wrong = line.miss(camera_at((0, 0)))
    move, miss = line.fit(camera_at)
    assert miss < 0.3 < wrong
    assert abs(move[0] - 1.5) < 0.6 and abs(move[1] - 2) < 0.8


def test_a_stepped_neighbour_places_a_flat_wall():
    flat = {"start": (7, 10), "end": (10, 10), "length": 3, "out": (0, -1)}
    stepped = {"start": (1, 10), "end": (8, 10), "length": 7, "out": (0, -1)}
    picture = photo(camera_at((1.5, 0)))
    lines = [Roofline(picture, flat, [[0, 8], [3, 8]]), Roofline(picture, stepped, [[0, 6], [4, 6], [5, 8], [7, 8]])]
    alone, _ = lines[0].fit(camera_at)
    move = together(lines, camera_at)
    assert abs(move[0] - 1.5) < 0.6 < abs(alone[0] - 1.5)
