import numpy as np
import shapely

from pits import without_pits

SIDE = 400
X, NORTH = np.meshgrid(np.arange(SIDE) - SIDE / 2 + 0.5, SIDE / 2 - 0.5 - np.arange(SIDE))
STREETS = [shapely.LineString([(-200, y), (200, y)]) for y in (-90, 90)] + [shapely.LineString([(x, -200), (x, 200)]) for x in (-90, 90)]
HALL = shapely.box(-15, -10, 15, 10)
SHOPS = [shapely.box(x, 60, x + 20, 80) for x in range(-80, 80, 25)]
BANKSIDE = [shapely.box(x, 18, x + 20, 40) for x in range(-80, 80, 25)]
TOWN = [HALL, *SHOPS]


def tilted():
    return (1300 + X * 0.03).astype("f4")


def dug(ground, deep=12, half=40, bank=1):
    away = np.maximum(np.abs(X), np.abs(NORTH))
    return (ground - np.clip((half - away) / bank, 0, 1) * deep).astype("f4")


def test_a_pit_around_a_building_is_filled_back_to_the_streets_on_both_sides():
    result = without_pits(dug(tilted()), TOWN, STREETS, STREETS, [])
    assert np.abs(result - tilted()).max() < 0.3


def test_ground_outside_the_pit_is_not_touched():
    before = dug(tilted())
    result = without_pits(before, TOWN, STREETS, STREETS, [])
    far = np.maximum(np.abs(X), np.abs(NORTH)) > 60
    assert (result[far] == before[far]).all()


def test_a_shelf_left_inside_the_pit_is_filled_too():
    ground = dug(tilted())
    shelf = (X > -40) & (X < 0) & (NORTH > 20) & (NORTH < 40)
    ground[shelf] = tilted()[shelf] - 3
    result = without_pits(ground, TOWN, STREETS, STREETS, [])
    assert np.abs(result - tilted()).max() < 0.4


def test_a_creek_through_town_is_kept():
    ground = tilted() - (np.abs(NORTH) < 12) * 7 * (np.abs(X) < 150)
    creek = shapely.LineString([(-200, 0), (200, 0)])
    assert (without_pits(ground, BANKSIDE, STREETS, [], []) != ground).any()
    assert (without_pits(ground, BANKSIDE, STREETS, [], [creek]) == ground).all()


def test_a_lake_and_a_quarry_are_kept():
    ground = dug(tilted())
    assert (without_pits(ground, TOWN, STREETS, STREETS, [shapely.box(-35, -35, 35, 35)]) == ground).all()


def test_an_underpass_is_kept():
    ground = tilted() - (np.abs(NORTH) < 14) * np.clip((60 - np.abs(X)) / 10, 0, 1) * 7
    road = shapely.LineString([(-200, 0), (200, 0)])
    assert (without_pits(ground, BANKSIDE, STREETS, STREETS, []) != ground).any()
    assert (without_pits(ground, BANKSIDE, [*STREETS, road], [*STREETS, road], []) == ground).all()


def test_a_hillside_and_a_bank_beside_buildings_are_kept():
    hill = (1300 + NORTH * 0.4 + (NORTH > 0) * 9).astype("f4")
    assert (without_pits(hill, TOWN, STREETS, STREETS, []) == hill).all()


def test_a_gentle_hollow_and_a_shallow_basin_are_kept():
    hollow = dug(tilted(), deep=9, half=50, bank=40)
    basin = dug(tilted(), deep=3)
    assert (without_pits(hollow, TOWN, STREETS, STREETS, []) == hollow).all()
    assert (without_pits(basin, TOWN, STREETS, STREETS, []) == basin).all()


def test_a_pit_away_from_town_is_kept():
    ground = dug(tilted())
    assert (without_pits(ground, [], [], [], []) == ground).all()
