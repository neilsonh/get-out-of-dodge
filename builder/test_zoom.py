import numpy as np
import rasterio
from rasterio.enums import Resampling
from rasterio.transform import from_origin

from zoom import level, zoomed


def picture(folder, step=1.0, crs=26913):
    file = folder / "photo.tif"
    with rasterio.open(file, "w", driver="GTiff", width=512, height=512, count=1, dtype="uint8", crs=crs, transform=from_origin(0, 0, step, step)) as target:
        target.write(np.full((1, 512, 512), 7, "uint8"))
        target.build_overviews([2, 4, 8], Resampling.average)
    return file


def test_a_small_picture_is_read_from_a_smaller_copy(tmp_path):
    file = picture(tmp_path)
    for pixel, wide in ((0.5, 512), (1, 512), (3.1, 256), (6.2, 128), (100, 64)):
        with zoomed(file, pixel) as source:
            assert source.width == wide and source.read(1).max() == 7


def test_a_copy_as_coarse_as_asked_for_is_only_used_when_that_is_enough(tmp_path):
    with rasterio.open(picture(tmp_path)) as source:
        assert level(source, 2) is None and level(source, 2, 1) == 0


def test_degrees_are_measured_on_the_ground(tmp_path):
    with rasterio.open(picture(tmp_path, 1 / 11132, 4326)) as source:
        assert level(source, 16) is None and level(source, 80) == 1
