import numpy as np

from far import clearest, filled
from horizon import joined, spots


def scene(tile, month, cloud):
    return {"properties": {"datetime": f"2026-{month}-10", "eo:cloud_cover": cloud, "s2:mgrs_tile": tile}, "assets": {"visual": {"href": f"{tile}-{month}-{cloud}"}}}


def test_first_ring_follows_the_edge_of_town():
    x, z, scale = spots(8, 4, 800)
    assert np.allclose(np.maximum(np.abs(x[0]), np.abs(z[0])), 800)
    assert scale[0] == 1 and np.isclose(scale[-1], 46)


def test_land_meets_the_town_without_a_step():
    heights = np.full((3, 4), 100.0)
    edge = np.array([90.0, 95, 100, 105])
    met = joined(heights, edge, np.array([1, 1.2, 2]))
    assert np.allclose(met[0], edge) and np.allclose(met[2], 100)


def test_missing_land_takes_the_nearest_height():
    assert filled(np.array([[5, np.nan], [5, np.nan]], "f4")).tolist() == [[5, 5], [5, 5]]


def test_summer_photos_win_and_every_tile_is_covered_first():
    found = clearest([scene("A", "01", 0), scene("A", "07", 3), scene("A", "08", 1), scene("B", "06", 5)])
    assert found == ["A-08-1", "B-06-5", "A-07-3"]
