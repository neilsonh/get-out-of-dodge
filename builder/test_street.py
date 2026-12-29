from concurrent.futures import ThreadPoolExecutor

import numpy as np
import shapely

from street import cover, crossings, curbside, footprint, local_grid, pavable, shore, walks

GRID_SIDE = 400


def road(points, width, kind="residential", use=None):
    return {"points": points, "width": width, "kind": kind, "use": use, "name": "Main"}


def pavement(stripes):
    bright = np.full((GRID_SIDE, GRID_SIDE), 100.0)
    if stripes:
        bright[:, 198:203] = 150
    return bright


CROSSWALK = road([[0, -8], [0, 8]], 1.8, "footway", "crosswalk")
STREET = shapely.box(-50, -5, 50, 5)


def test_crosswalk_runs_curb_to_curb_and_reads_paint_from_the_photo():
    town, far = {"roads": [CROSSWALK]}, shapely.box(500, 500, 501, 501)
    [(ax, az, bx, bz, marked)] = crossings(town, STREET, far, pavement(True))
    assert (ax, bx, {az, bz}, marked) == (0, 0, {-5, 5}, 1)
    assert crossings(town, STREET, far, pavement(False))[0][4] == 0


def test_crosswalk_near_a_main_street_is_always_painted():
    assert crossings({"roads": [CROSSWALK]}, STREET, STREET, pavement(False))[0][4] == 1


def test_things_in_the_road_move_to_the_curb():
    assert curbside(STREET, 3, 4) == (3, 5.6)
    assert curbside(STREET, 3, 9) == (3, 9)


def test_no_sidewalk_or_path_covers_the_road():
    town = {
        "roads": [
            road([[-80, 0], [80, 0]], 10),
            road([[-80, 7], [80, 7]], 1.8, "footway", "sidewalk"),
            road([[20, -40], [20, 40]], 1.8, "footway"),
        ],
        "buildings": [],
    }
    green = np.zeros((GRID_SIDE, GRID_SIDE), bool)
    with ThreadPoolExecutor(4) as pool:
        paved, *_ = walks(town, green, local_grid(200), pavement(False), [footprint(building) for building in town["buildings"]], pool)
    for name in ("walks", "paths"):
        points = np.array(paved[name]["points"]).reshape(-1, 2)
        assert len(points)
        beside = points[np.abs(points[:, 0]) < 75]
        assert (np.abs(beside[:, 1]) >= 4.9).all()


def test_shore_measures_out_from_the_road_and_ignores_the_curb():
    town = {"roads": [road([[-100, 0], [100, 0]], 10)]}
    walk = shapely.box(-100, 5, 100, 8)
    edge = shore(town, STREET, walk, local_grid(200), GRID_SIDE)
    middle = edge[:, 100].astype(int)
    lawn, curb = middle[100:], middle[:100][::-1]
    assert lawn[2] < 128 < lawn[5] < lawn[6]
    assert curb[4] < 128 and curb[6] < 128
    assert curb[9] == 255


def test_steep_ground_is_pavement_only_beside_a_street():
    across = np.arange(101) * 2.0
    hill = np.tile(np.clip(across - 100, 0, None) * 0.5, (101, 1)).astype("f4")
    edge = np.full((200, 200), 255, "uint8")
    edge[150:] = 0
    share = pavable(hill, 2, edge)
    assert share.shape == (200, 200)
    assert share[:, :85].min() == 1
    assert share[:140, 115:190].max() == 0
    assert share[146:, 115:190].min() == 1
    colors = np.full((3, 400, 400), 120, "f4")
    kinds = np.asarray(cover(colors, np.zeros((400, 400), bool), None, edge, hill, 2))
    assert kinds[100, 40, 1] == 255 and kinds[100, 160, 1] == 0 and kinds[..., 0].max() == 0
