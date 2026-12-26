import numpy as np
import shapely

from grade import grade

SIDE = 41
X, NORTH = np.meshgrid(np.arange(SIDE) * 2 - 40.0, 40 - np.arange(SIDE) * 2.0)
NOWHERE = np.zeros((SIDE, SIDE), bool)
EAST = shapely.LineString([(-40, 0), (40, 0)])


def test_road_beside_a_bank_is_level_across_and_the_bank_stays():
    bank = np.maximum(0, NORTH - 1) * 0.4
    result = grade(bank, 2, [(EAST, 8)], NOWHERE)
    across = result[:, 20]
    assert np.ptp(across[np.abs(NORTH[:, 20]) <= 4]) < 0.45
    assert (result[NORTH > 10] == bank[NORTH > 10]).all()


def test_steep_street_keeps_its_climb():
    hill = X * 0.2
    result = grade(hill, 2, [(EAST, 8)], NOWHERE)
    inside = np.abs(X) < 30
    assert np.abs(result - hill)[inside].max() < 0.05


def test_gentle_ground_and_ground_under_buildings_are_left_alone():
    gentle = NORTH * 0.03
    assert np.allclose(grade(gentle, 2, [(EAST, 8)], NOWHERE), gentle, atol=0.01)
    steep = NORTH * 0.4
    assert (grade(steep, 2, [(EAST, 8)], ~NOWHERE) == steep).all()
