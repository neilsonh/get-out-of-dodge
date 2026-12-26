import numpy as np

from depth import read_wall

WALL = {"start": (0, 0), "end": (12, 0), "length": 12, "out": (0, -1), "top": 6}


def cloud():
    s, t = np.meshgrid(np.arange(-0.2, 12.2, 0.15), np.arange(-2.5, 5, 0.12))
    s, t = s.ravel(), t.ravel()
    roof = np.where(s < 6, 6.5, 5.5)
    z = np.where(t <= 0.4, roof, 0.0)
    awning = (t > 0.4) & (t < 2.4)
    z = np.where(awning, 4 - (t - 0.4) * 0.5, z)
    return np.column_stack([s, -t, z])


def test_wall_position_outline_and_awning():
    shape = read_wall(WALL, cloud(), 0)
    assert abs(shape["offset"] - 0.4) < 0.25
    heights = [up for _, up in shape["outline"]]
    assert max(heights) == 6.5 and min(heights) == 5.5
    (cover,) = shape["covers"]
    assert abs(cover["reach"] - 2) < 0.3
    assert abs(cover["top"] - 4) < 0.2 and abs(cover["low"] - 3) < 0.2
    assert cover["from"] < 0.6 and cover["to"] > 11.4


def test_open_ground_has_no_wall():
    points = cloud()
    points[:, 2] = 0
    assert read_wall(WALL, points, 0) is None
