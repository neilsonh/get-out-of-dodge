import json

import numpy as np

from walls import Walls, level_front

SQUARE = [[10, 0], [0, 0], [0, 20], [10, 20]]
SHELL = {"points": [[10, 0], [5, 0], [0, 0], [0, 20], [10, 20]], "rim": [4, 6, 4, 4, 4]}
HOUSE = {"id": "a", "points": SQUARE, "floor": 100, "height": 4, "ridge": 7, "gable": None, "shell": None}


def walls(folder, building, shapes=()):
    folder.mkdir(parents=True)
    (folder / "town.json").write_text(json.dumps({"size": 100, "grid": 1, "side": 101, "buildings": [building]}))
    np.zeros((101, 101), "<f4").tofile(folder / "terrain.bin")
    return {wall["edge"]: wall for wall in Walls(folder, shapes).near(0, 0, 60)}


def test_a_gable_end_comes_to_a_point_and_a_long_side_is_level(tmp_path):
    found = walls(tmp_path / "towns" / "x", {**HOUSE, "gable": SQUARE})
    ends = [wall["crown"] for wall in found.values() if wall["length"] == 10]
    sides = [wall["crown"] for wall in found.values() if wall["length"] == 20]
    assert ends == [[[0, 104], [5, 107], [10, 104]]] * 2
    assert sides == [[[0, 104], [20, 104]]] * 2


def test_a_scanned_shell_gives_each_wall_its_own_top(tmp_path):
    found = walls(tmp_path / "towns" / "x", {**HOUSE, "shell": SHELL})
    assert found[0]["crown"] == [[0, 104], [5, 106], [10, 104]]
    assert found[0]["top"] == 106 and found[2]["top"] == 104


def test_a_level_front_hides_the_roof_behind_it(tmp_path):
    shape = {"id": "a", "edge": 0, "offset": 0, "outline": [[0, 107], [10, 107]], "covers": []}
    found = walls(tmp_path / "towns" / "x", {**HOUSE, "shell": SHELL}, [shape])
    assert found[0]["crown"] is None and found[0]["top"] == 107 and found[0]["line"] == shape["outline"]
    assert found[1]["line"] is None


def test_only_a_flat_top_as_high_as_the_roof_is_a_level_front():
    roof = [[0, 104], [5, 106], [10, 104]]
    assert level_front(roof, [[0, 107], [10, 107]])
    assert not level_front(roof, [[0, 102], [10, 102]])
    assert not level_front(roof, [[0, 104], [5, 107], [10, 104]])


def test_every_wall_faces_away_from_its_building(tmp_path):
    for wall in walls(tmp_path / "towns" / "x", HOUSE).values():
        middle = np.add(wall["start"], wall["end"]) / 2 + wall["out"]
        assert not (0 < middle[0] < 10 and -20 < middle[1] < 0)


def test_a_wide_building_can_be_seen_from_farther_away():
    from walls import FARTHEST, reach_of

    def box(wide, deep):
        return [(0, 0), (wide, 0), (wide, deep), (0, deep)]

    assert reach_of(box(12, 10)) == FARTHEST
    assert reach_of(box(80, 12)) == FARTHEST
    assert 100 < reach_of(box(40, 36)) < 150
    assert reach_of(box(200, 200)) == 150
