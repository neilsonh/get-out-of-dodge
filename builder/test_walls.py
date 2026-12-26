import numpy as np
import shapely

from walls import Walls


def street(blocker):
    walls = Walls.__new__(Walls)
    walls.shapes = [shapely.box(0, 0, 40, 10), blocker]
    walls.index = shapely.STRtree(walls.shapes)
    return walls


WALL = {"start": (40, 0), "end": (0, 0), "out": (0, -1)}


def test_a_neighbour_hiding_one_end_lowers_the_open_share():
    walls = street(shapely.box(0, -6, 4, -3))
    assert walls.clear(WALL, 20, -20)
    assert 0.7 < walls.open_share(WALL, 20, -20) < 1


def test_an_empty_street_is_fully_open():
    walls = street(shapely.box(100, 100, 101, 101))
    assert np.isclose(walls.open_share(WALL, 20, -20), 1)
