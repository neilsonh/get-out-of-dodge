import shapely

from medians import planted, split

HALF = {"name": "State", "kind": "primary", "width": 12, "oneway": True}
EAST = shapely.LineString([(0, 0), (200, 0)])
WEST = shapely.LineString([(200, 16), (0, 16)])
CROSS = shapely.LineString([(100, -50), (100, 50)])


def test_the_gap_between_two_halves_becomes_a_median():
    pieces = split([(EAST, HALF), (WEST, HALF)])
    middle = shapely.union_all(pieces)
    assert middle.contains(shapely.Point(100, 8))
    assert not middle.intersects(EAST.buffer(6)) and not middle.intersects(WEST.buffer(6))


def test_a_crossing_street_cuts_the_median():
    side = {"name": "Center", "kind": "tertiary", "width": 9, "oneway": False}
    pieces = split([(EAST, HALF), (WEST, HALF), (CROSS, side)])
    assert len(pieces) == 2 and not shapely.union_all(pieces).intersects(CROSS.buffer(6))


def test_an_ordinary_street_has_no_median():
    assert split([(EAST, {**HALF, "oneway": False}), (WEST, {**HALF, "oneway": False})]) == []


def test_plants_stand_inside_the_median():
    piece = shapely.box(0, 0, 80, 4)
    spots = planted(piece, 8)
    assert len(spots) == 9 or len(spots) == 10
    assert all(piece.contains(shapely.Point(x, -z)) for x, z in spots)
