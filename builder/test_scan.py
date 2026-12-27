import io

import laspy
import numpy as np

from scan import Scan, stripped


def test_points_come_with_their_kind_and_without_noise():
    cloud = laspy.create(point_format=6)
    cloud.x, cloud.y, cloud.z = np.arange(3.0), np.arange(3.0), np.arange(3.0)
    cloud.classification = [2, 7, 1]
    packed = io.BytesIO()
    cloud.write(packed, do_compress=True)
    scan = Scan.__new__(Scan)
    scan.pull = lambda path: packed.getvalue()
    x, _, _, kind = scan.points("0-0-0-0")
    assert x.tolist() == [0, 2] and kind.tolist() == [2, 1]


def test_a_scan_without_standing_buildings_is_bare_ground():
    assert stripped(0, 400)
    assert stripped(12, 400)


def test_a_scan_that_shows_most_buildings_is_kept():
    assert not stripped(350, 400)


def test_a_place_with_hardly_any_buildings_is_not_judged():
    assert not stripped(0, 3)
