import numpy as np
import shapely
from rasterio.coords import BoundingBox

from roofs import scanned_roof

BOUNDS = BoundingBox(0, 0, 40, 40)
HOUSE = shapely.box(10, 12, 24, 28)


def surface(shape):
    x = np.arange(80) * 0.5 + 0.25
    columns, rows = np.meshgrid(x, 40 - x)
    return shape(columns, rows).astype("f4")


def test_pitched_roof_keeps_its_ridge():
    height = surface(lambda x, y: 9 - 0.6 * np.abs(x - 17))
    points, heights, faces, _ = scanned_roof(height, BOUNDS, HOUSE, 4.5)
    peak = points[heights.argmax()]
    assert abs(peak[0] - 17) < 1.3
    assert 8 < heights.max() <= 9
    area = sum(shapely.Polygon(points[face]).area for face in faces)
    assert abs(area - HOUSE.area) < 1


def test_flat_roof_is_left_flat():
    height = surface(lambda x, y: np.full_like(x, 6))
    assert scanned_roof(height, BOUNDS, HOUSE, 6) is None


def test_missing_scan_is_skipped():
    height = surface(lambda x, y: np.full_like(x, np.nan))
    assert scanned_roof(height, BOUNDS, HOUSE, 4) is None


def test_tree_over_a_building_is_not_a_roof():
    height = surface(
        lambda x, y: 9 + 1.2 * np.sin(x * 1.7) * np.cos(y * 1.5) - 0.02 * (x - 17) ** 2
    )
    assert scanned_roof(height, BOUNDS, HOUSE, 5) is None


def test_narrow_building_does_not_stop_the_town():
    height = surface(lambda x, y: 9 - 0.6 * np.abs(x - 17))
    assert scanned_roof(height, BOUNDS, shapely.box(14, 4, 16.4, 36), 4) is None
