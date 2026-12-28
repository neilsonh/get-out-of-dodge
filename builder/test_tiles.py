import laspy
import numpy as np
import rasterio
from pyproj import CRS
from rasterio.transform import from_bounds

from tiles import TILES, latest, survey_of, tiled


def item(survey, name, published):
    return {"downloadURL": f"https://x/Elevation/LPC/Projects/{survey}/LAZ/{name}.laz", "publicationDate": published, "sizeInBytes": 1}


def cloud(file, crs, x, y, z, kinds):
    header = laspy.LasHeader(point_format=6, version="1.4")
    header.scales, header.offsets = [0.001] * 3, [x.min(), y.min(), 0]
    header.add_crs(CRS(crs))
    points = laspy.LasData(header)
    points.x, points.y, points.z, points.classification = x, y, z, kinds
    points.write(file)


def place(tmp_path, high):
    with rasterio.open(tmp_path / "elevation.tif", "w", driver="GTiff", width=20, height=20, count=1, dtype="float32", crs=32611, transform=from_bounds(500000, 4800000, 500020, 4800020, 20, 20)) as target:
        target.write(np.full((20, 20), high, "f4"), 1)
    (tmp_path / TILES).mkdir()
    x, y = (axis.ravel() for axis in np.meshgrid(500000.25 + np.arange(40) / 2, 4800000.25 + np.arange(40) / 2))
    return x, y


def test_the_newest_survey_is_used_alone():
    old, new = item("A/old", "1", "2015-01-01"), item("B/new", "2", "2024-05-01")
    assert survey_of(new) == "B/new"
    assert latest([old, new, old]) == [new] and latest([]) == []


def test_scan_files_become_heights_without_the_noise(tmp_path):
    x, y = place(tmp_path, 100)
    kinds = np.where((x < 500001) & (y < 4800001), 7, 1)
    cloud(tmp_path / TILES / "a.laz", "EPSG:32611+5703", x, y, np.full(len(x), 106.0), kinds)
    (_, height, *_), = tiled(tmp_path, 40)
    assert np.isnan(height[-2:, :2]).all()
    assert np.allclose(height[:-2], 6, atol=0.01)


def test_heights_in_feet_are_read_as_meters(tmp_path):
    x, y = place(tmp_path, 100)
    cloud(tmp_path / TILES / "a.laz", "EPSG:32611+6360", x, y, np.full(len(x), 110 / 0.3048), np.ones(len(x)))
    (_, height, *_), = tiled(tmp_path, 40)
    assert np.allclose(height, 10, atol=0.01)


def test_a_place_without_files_has_no_heights(tmp_path):
    place(tmp_path, 100)
    assert list(tiled(tmp_path, 40)) == []


def test_a_busy_listing_is_asked_again(monkeypatch):
    import io

    import tiles

    replies = [OSError("busy"), io.BytesIO(b"not ready"), io.BytesIO(b'{"items": []}')]

    def answer(*_, **__):
        reply = replies.pop(0)
        if isinstance(reply, OSError):
            raise reply
        return reply

    monkeypatch.setattr(tiles.urllib.request, "urlopen", answer)
    monkeypatch.setattr(tiles.time, "sleep", lambda _: None)
    assert tiles.listed((0, 0, 1, 1)) == [] and not replies
