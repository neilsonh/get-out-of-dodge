import numpy as np
import rasterio
from rasterio.transform import from_origin

from drift import lowest
from finder import BUILDING, SKY
from skyline import GROUND, SCAN, SIDE, land_of, skyline

HERE = {"east": 1.0, "north": -2.0, "up": 2.0}


def street():
    land = np.zeros((400, 400), "f4")
    land[180:196, 170:240] = 7
    land[215:240, 150:190] = 11
    land[212:230, 205:222] = 5
    return land


class Photo:
    def __init__(self, land, spot, cloudy=False):
        self.land, self.spot, self.cloudy = land, np.array(spot), cloudy

    def project(self, points):
        return points[:, 0] - HERE["east"], (points[:, 1] - HERE["north"], points[:, 2] - HERE["up"])

    def at(self, x, rest):
        y, z = rest
        if self.cloudy:
            return np.full(len(x), BUILDING)
        away = np.arange(0.5, 90, 0.25)
        ways = np.column_stack([x, y]) / np.hypot(x, y)[:, None]
        columns = ((self.spot[0] + ways[:, :1] * away) * 2 + 200).astype(int)
        rows = (200 - (self.spot[1] + ways[:, 1:] * away) * 2).astype(int)
        roof = ((self.land[np.clip(rows, 0, 399), np.clip(columns, 0, 399)] - 2) / away).max(axis=1)
        return np.where(z / np.hypot(x, y) > roof, SKY, BUILDING)


def test_a_photo_is_placed_where_the_scan_has_its_skyline():
    costs = skyline(street(), Photo(street(), (3.0, -3.5)), HERE)
    assert np.allclose(lowest(costs.reshape(SIDE, SIDE)), (2, -1.5), atol=0.5)


def test_a_photo_that_sees_no_sky_says_nothing():
    assert skyline(street(), Photo(street(), (1, -2), cloudy=True), HERE) is None


def test_wires_are_left_out_of_the_scan(tmp_path):
    with rasterio.open(tmp_path / GROUND, "w", driver="GTiff", width=20, height=20, count=1, dtype="float32", transform=from_origin(0, 0, 1, 1)) as target:
        target.write(np.full((1, 20, 20), 100, "f4"))
    tall = np.zeros((40, 40), "f2")
    tall[10], tall[20:30, 20:30], tall[0, 0] = 8, 6, np.nan
    np.save(tmp_path / SCAN, tall)
    land = land_of(tmp_path)
    assert land[10, 5] == 100 and land[25, 25] == 106 and land[0, 0] == 100
