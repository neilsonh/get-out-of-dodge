import copy

import numpy as np

from steeples import needled, raised


def town(use="religious"):
    return [{"points": [[-6, -15], [6, -15], [6, 15], [-6, 15]], "floor": 0, "height": 6, "ridge": None, "gable": None, "shell": None, "tops": [], "use": use, "name": None}]


def scan(spire=20):
    side = 200
    x, z = np.meshgrid((np.arange(side) + 0.5) / 2 - 50, (np.arange(side) + 0.5) / 2 - 50)
    heights = np.where((abs(x) < 6) & (abs(z) < 15), 6.0, 0.0)
    tower = (abs(x) < 2) & (abs(z + 12) < 2)
    heights[tower] = spire
    return heights.astype("f4"), np.full((4, side, side), 100, "uint8")


def test_a_church_tower_is_raised_from_the_scan():
    heights, aerial = scan()
    church = raised(town(), heights, aerial, [])[0]
    assert church["tops"] and all(top["scanned"] for top in church["tops"])
    assert abs(max(top["height"] for top in church["tops"]) - 20) < 1.5


def test_a_plain_building_keeps_its_box():
    heights, aerial = scan()
    assert not raised(town(None), heights, aerial, [])[0]["tops"]


def test_a_tree_is_not_a_tower():
    heights, aerial = scan()
    aerial[3][heights > 10] = 250
    assert not raised(town(), heights, aerial, [])[0]["tops"]


def test_running_it_twice_changes_nothing():
    heights, aerial = scan()
    once = raised(town(), heights, aerial, [])
    assert raised(copy.deepcopy(once), heights, aerial, []) == once


def test_a_narrow_tip_becomes_the_point_of_the_spire():
    levels = [[0, 10, 3.0], [10, 14, 1.5]]
    assert needled(levels, 19) == (levels[:1], 19)
    corner = [[0, 10, 9.0], [10, 14, 1.5]]
    assert needled(corner, 19) == (corner[:1], 10)
