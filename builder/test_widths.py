import shapely

from widths import measure

ROAD = shapely.LineString([(0, 0), (100, 0)])
LEFT = shapely.LineString([(0, 7), (100, 7)])
RIGHT = shapely.LineString([(0, -7), (100, -7)])


def bare(x, y):
    return False


def test_width_comes_from_the_sidewalks_on_both_sides():
    assert measure([(ROAD, ("Main", "residential"))], [LEFT, RIGHT], bare) == [11.0]


def test_one_sidewalk_is_not_enough():
    assert measure([(ROAD, ("Main", "residential"))], [LEFT], bare) == [None]


def test_no_sidewalks_mapped_keeps_the_default():
    assert measure([(ROAD, ("Main", "residential"))], [], bare) == [None]


def test_grass_between_curb_and_sidewalk_is_not_road():
    assert measure([(ROAD, ("Main", "residential"))], [LEFT, RIGHT], lambda x, y: abs(y) >= 4) == [8.0]


def test_short_piece_borrows_from_the_rest_of_its_street():
    short = shapely.LineString([(200, 0), (215, 0)])
    street = ("Main", "residential")
    assert measure([(ROAD, street), (short, street)], [LEFT, RIGHT], bare) == [11.0, 11.0]


def test_sidewalk_across_another_road_is_ignored():
    other = shapely.LineString([(0, 4), (100, 4)])
    found = measure([(ROAD, ("Main", "residential")), (other, ("Side", "residential"))], [LEFT, RIGHT], bare)
    assert found == [None, None]
