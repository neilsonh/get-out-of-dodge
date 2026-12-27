import json
import zipfile

import numpy as np
import rasterio
from rasterio.transform import from_bounds

from surface import above, laid, newest, raster_in, utah, year


def survey(product="First Return DSM", resolution=".5 meter", collected="2023", path="https://x/", index="tiles"):
    return {"Product": product, "Resolution": resolution, "Year_Collected": collected, "FTP_Path": path, "Tile_Index": index, "Project_Name": index}


def raster(path, bounds, values, crs=32612):
    side = values.shape[0]
    with rasterio.open(path, "w", driver="GTiff", width=side, height=side, count=1, dtype="float32", crs=crs, transform=from_bounds(*bounds, side, side), nodata=-9999) as target:
        target.write(values.astype("f4"), 1)


def test_the_newest_fine_surface_comes_first():
    old, new = survey(collected="Fall 2013 Spr 2014", index="old"), survey(index="new")
    bare, coarse, missing = survey(product="Bare Earth DEM"), survey(resolution="1 Meter"), survey(path="n/a")
    assert newest([old, bare, coarse, new, missing]) == [new, old]
    assert year("Fall 2013 Spr 2014") == 2014 and year(None) == 0


def test_the_ground_is_taken_off_the_surface():
    height = above(np.array([[105.0, 105], [900, 80]]), np.array([[100.0]]))
    assert height[0, 0] == 5 and np.isnan(height[1]).all()


def test_tiles_are_joined_into_one_surface(tmp_path):
    raster(tmp_path / "a.tif", (0, 0, 10, 20), np.full((20, 20), 1))
    raster(tmp_path / "b.tif", (10, 0, 20, 20), np.full((20, 20), 2))
    joined = laid([tmp_path / "a.tif", tmp_path / "b.tif"], (0, 0, 20, 20), 32612, 40)
    assert (joined[:, :20] == 1).all() and (joined[:, 20:] == 2).all()


def test_a_survey_is_found_unpacked_and_measured(tmp_path):
    bounds = 424000, 4513000, 424100, 4513100
    raster(tmp_path / "elevation.tif", bounds, np.full((100, 100), 1300))
    raster(tmp_path / "surface.tif", bounds, np.full((200, 200), 1310))
    with zipfile.ZipFile(tmp_path / "tile.zip", "w") as packed:
        packed.write(tmp_path / "surface.tif", "surface.tif")
    store = tmp_path / "points"
    store.mkdir()

    def fetch(url):
        if url.endswith("T1.zip"):
            return (tmp_path / "tile.zip").read_bytes()
        found = survey() if "LiDAR_Extents" in url else {"TILE": "T1", "PATH": "https://x/", "EXT": ".zip"}
        return json.dumps({"features": [{"attributes": found}]}).encode()

    [(name, height, _, _)] = utah(tmp_path, store, fetch, 200)
    assert name == "tiles" and (height == 10).all()
    assert raster_in(store / "T1.zip").endswith("surface.tif")


def test_places_outside_utah_ask_nothing(tmp_path):
    raster(tmp_path / "elevation.tif", (730000, 4208000, 730100, 4208100), np.zeros((100, 100)), 32610)
    assert list(utah(tmp_path, tmp_path, None, 200)) == []
