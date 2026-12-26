import numpy as np
import shapely
from rasterio.coords import BoundingBox

from outline import CELL, trace

BOUNDS = BoundingBox(0, 0, 60, 60)


def scan(shape):
    count = int(60 / CELL)
    x, y = np.meshgrid((np.arange(count) + 0.5) * CELL, 60 - (np.arange(count) + 0.5) * CELL)
    inside = shapely.contains_xy(shape, x.ravel(), y.ravel()).reshape(count, count)
    return np.where(inside, 8.0, 0.0).astype("float16")


def test_shifted_box_moves_onto_the_scanned_roof():
    real = shapely.box(20, 20, 40, 34)
    mapped = shapely.box(21.2, 20, 41.2, 34)
    found = trace(scan(real), BOUNDS, mapped, [])
    assert found.symmetric_difference(real).area < 0.08 * real.area


def test_rounded_corner_is_cut():
    real = shapely.box(20, 20, 40, 34).intersection(shapely.Point(36, 30).buffer(4).union(shapely.box(20, 20, 36, 34)).union(shapely.box(20, 20, 40, 30)))
    found = trace(scan(real), BOUNDS, shapely.box(20, 20, 40, 34), [])
    assert not found.contains(shapely.Point(39.6, 33.6))
    assert found.contains(shapely.Point(39.6, 21))


def test_party_wall_stays_put():
    real = shapely.box(20, 20, 40, 34)
    neighbor = shapely.box(40, 20, 55, 34)
    mapped = shapely.box(20, 20, 40, 34)
    found = trace(scan(real.union(neighbor)), BOUNDS, mapped, [neighbor])
    assert abs(found.bounds[2] - 40) < 0.05


def test_no_scan_keeps_the_map_shape():
    mapped = shapely.box(20, 20, 40, 34)
    assert trace(np.zeros((120, 120), "float16"), BOUNDS, mapped, []) is mapped


def test_a_straight_cut_corner_becomes_one_wall():
    real = shapely.Polygon([(20, 20), (40, 20), (40, 31), (37, 34), (20, 34)])
    found = trace(scan(real), BOUNDS, shapely.box(20, 20, 40, 34), [])
    assert len(found.exterior.coords) - 1 == 5
    assert found.symmetric_difference(real).area < 4


def test_a_pole_at_a_cut_corner_is_not_roof():
    real = shapely.Polygon([(20, 20), (40, 20), (40, 31), (37, 34), (20, 34)])
    heights = scan(real)
    heights[int((60 - 34.5) / CELL) : int((60 - 33) / CELL), int(38.5 / CELL) : int(40.5 / CELL)] = 13
    found = trace(heights, BOUNDS, shapely.box(20, 20, 40, 34), [])
    assert not found.contains(shapely.Point(39.6, 33.6))


def test_a_square_corner_stays_square():
    real = shapely.box(20, 20, 40, 34)
    found = trace(scan(real), BOUNDS, shapely.box(20, 20, 40, 34), [])
    assert len(found.exterior.coords) - 1 == 4


def test_a_corner_under_a_tree_stays_square():
    heights = scan(shapely.box(20, 20, 40, 34))
    heights[int((60 - 36) / CELL) : int((60 - 30) / CELL), int(36 / CELL) : int(43 / CELL)] = 15
    found = trace(heights, BOUNDS, shapely.box(20, 20, 40, 34), [])
    assert found.contains(shapely.Point(39.6, 33.6))
