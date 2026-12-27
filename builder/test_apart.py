from types import SimpleNamespace

import numpy as np
import shapely

from build import Town


def test_each_piece_of_a_split_building_gets_its_own_height():
    town = Town.__new__(Town)
    town.scan = np.zeros((200, 200))
    town.scan[:100] = 38
    town.scan[100:] = 6
    town.bounds = SimpleNamespace(left=0, bottom=0, right=100, top=100)
    town.measured = {"temple": {"middle": 38}, "shop": {"middle": 9}}
    found = [(shapely.box(10, 10, 40, 40), "temple"), (shapely.box(10, 60, 40, 90), "temple"), (shapely.box(60, 10, 90, 40), "shop")]
    town.measure_apart(found, ["temple", "temple-2", "shop"])
    assert town.measured["temple"]["middle"] == 6
    assert town.measured["temple-2"]["middle"] == 38
    assert town.measured["shop"] == {"middle": 9}
