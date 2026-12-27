import math

import numpy as np
import shapely

from lots import STALL, Space, beside_aisles, in_rows, junctions, lane_count, open_lots, queues, signals, unmapped

MAIN = {"name": "Main", "kind": "primary", "width": 18, "oneway": False}
SIDE = {"name": "Side", "kind": "tertiary", "width": 9, "oneway": False}
ACROSS = (shapely.LineString([(-90, 0), (90, 0)]), MAIN)
UP = (shapely.LineString([(0, -90), (0, 90)]), SIDE)


def lot(aisle=None):
    space = Space(200, [aisle.buffer(3)] if aisle else [])
    shape = shapely.box(-30, -9, 30, 9)
    return space, space.drawn([shape]), shape


def test_stalls_line_both_sides_of_an_aisle():
    aisle = shapely.LineString([(-30, 0), (30, 0)])
    space, allowed, shape = lot(aisle)
    found = beside_aisles(space, allowed, shape, [aisle])
    assert 36 <= len(found) <= 44
    assert {round(y > 0) for _, y, _ in found} == {0, 1}


def test_a_lot_without_aisles_still_leaves_room_to_drive():
    space, allowed, shape = lot()
    found = in_rows(space, allowed, shape)
    rows = sorted({round(abs(y), 1) for _, y, _ in found})
    assert len(found) > 30 and min(rows) - STALL[1] / 2 > 2.5


def test_stalls_never_overlap():
    space, allowed, shape = lot()
    first = len(in_rows(space, allowed, shape))
    assert first and not in_rows(space, allowed, shape)


def test_a_garage_is_not_an_open_lot():
    yard, below, light = shapely.box(0, 0, 40, 40), shapely.box(50, 0, 90, 40), shapely.Point(5, 5)
    lots, garages = open_lots([(yard, "parking", None), (below, "parking", "underground"), (light, "traffic_signals", None)])
    assert lots == [yard] and garages == [below]


def test_a_paved_square_marked_as_a_park_gets_no_cars():
    space = Space(200, [])
    cover = np.zeros((200, 200, 4), "uint8")
    cover[..., 1] = 255
    park, shops = shapely.box(-100, -100, 0, 100), shapely.box(-100, -100, 100, 100)
    found = unmapped(cover, 200, space, [park], shops)
    assert found and all(piece.intersection(park.buffer(-2)).area == 0 for piece in found)


def test_signal_points_around_one_crossing_are_one_junction():
    assert len(junctions([(0, 0), (12, 0), (12, 14), (200, 0)])) == 2


def test_every_way_into_a_crossing_gets_a_signal():
    masts, held = signals([(0, 0)], [ACROSS, UP])
    assert len(masts) == len(held) == 4
    assert all(4.5 <= mast[3] <= 13 for mast in masts)


def test_waiting_cars_stop_before_the_crossing_in_their_own_lane():
    _, held = signals([(0, 0)], [ACROSS, UP])
    cars = np.array(queues(held, {}))
    assert len(cars) and (np.abs(cars[:, :2]).max(axis=1) > 9).all()
    for x, z, angle in cars:
        assert (math.sin(angle) * -x + math.cos(angle) * -z) > 0


def test_one_lane_is_always_open_at_a_light():
    _, held = signals([(0, 0)], [ACROSS, UP])
    for line, road, at, turn in held:
        lanes = lane_count(road, False)
        cars = queues([(line, road, at, turn)], {})
        across = {round(z if abs(math.sin(angle)) > 0.5 else x) for x, z, angle in cars}
        assert lanes == 1 or len(across) < lanes


def test_lanes_follow_the_width():
    assert lane_count(MAIN, False) == 2
    assert lane_count({**MAIN, "width": 13, "oneway": True}, False) == 4
    assert lane_count(SIDE, True) == 1
