from start import start


def road(kind, x, width=9):
    return {"kind": kind, "width": width, "points": [[x, -200], [x, 200]]}


def town(roads, places=(), buildings=()):
    return {"roads": roads, "places": [{"at": spot} for spot in places], "buildings": [{"points": points} for points in buildings]}


def stores(x):
    return [(x + side, 5 * row) for side in (-12, 12) for row in range(-6, 7)]


def test_the_game_starts_on_the_street_with_the_stores():
    assert start(town([road("primary", 100), road("residential", 160)], stores(160)))[0] == 160


def test_a_main_road_wins_when_neither_street_has_stores():
    assert start(town([road("residential", 20), road("primary", 40)]))[0] == 40


def test_the_start_stays_near_the_chosen_spot():
    assert start(town([road("residential", 20), road("primary", 500)], stores(500)))[0] == 20


def test_no_one_starts_on_a_footpath_or_inside_a_building():
    assert start(town([road("footway", 5, 2), road("residential", 30)]))[0] == 30
    covered = [[20, -50], [40, -50], [40, 50], [20, 50]]
    assert abs(start(town([road("residential", 30)], buildings=[covered]))[1]) > 50


def test_a_place_with_no_streets_starts_in_the_middle():
    assert start(town([])) == [0, 0]
