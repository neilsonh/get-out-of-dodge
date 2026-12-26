import shapely

from widths import measure

ROAD = shapely.LineString([(0, 0), (100, 0)])
LEFT = shapely.LineString([(0, 7), (100, 7)])
RIGHT = shapely.LineString([(0, -7), (100, -7)])


def bare(x, y):
    return False


def test_width_comes_from_the_sidewalks_on_both_sides():
    assert measure([(ROAD, ("Main", "residential", False))], [LEFT, RIGHT], bare) == [11.0]


def test_one_sidewalk_is_not_enough():
    assert measure([(ROAD, ("Main", "residential", False))], [LEFT], bare) == [None]


def test_no_sidewalks_mapped_keeps_the_default():
    assert measure([(ROAD, ("Main", "residential", False))], [], bare) == [None]


def test_grass_between_curb_and_sidewalk_is_not_road():
    assert measure([(ROAD, ("Main", "residential", False))], [LEFT, RIGHT], lambda x, y: abs(y) >= 4) == [8.0]


def test_short_piece_borrows_from_the_rest_of_its_street():
    short = shapely.LineString([(200, 0), (215, 0)])
    street = ("Main", "residential", False)
    assert measure([(ROAD, street), (short, street)], [LEFT, RIGHT], bare) == [11.0, 11.0]


def test_sidewalk_across_another_road_is_ignored():
    other = shapely.LineString([(0, 4), (100, 4)])
    found = measure([(ROAD, ("Main", "residential", False)), (other, ("Side", "residential", False))], [LEFT, RIGHT], bare)
    assert found == [None, None]


EAST = shapely.LineString([(0, 0), (100, 0)])
WEST = shapely.LineString([(100, 20), (0, 20)])
STATE = ("State", "primary", True)


def test_each_half_of_a_divided_road_leaves_room_for_the_median():
    walks = [shapely.LineString([(0, -12), (100, -12)]), shapely.LineString([(0, 32), (100, 32)])]
    assert measure([(EAST, STATE), (WEST, STATE)], walks, bare) == [18.6, 18.6]
    near = [shapely.LineString([(0, -8), (100, -8)]), shapely.LineString([(0, 28), (100, 28)])]
    assert measure([(EAST, STATE), (WEST, STATE)], near, bare) == [13.0, 13.0]


def test_a_divided_road_without_sidewalks_never_fills_the_median():
    close = shapely.LineString([(100, 9), (0, 9)])
    assert measure([(EAST, STATE), (close, STATE)], [], bare) == [7.6, 7.6]


def test_two_one_way_streets_running_the_same_way_are_not_halves():
    assert measure([(EAST, STATE), (WEST.reverse(), STATE)], [], bare) == [None, None]
