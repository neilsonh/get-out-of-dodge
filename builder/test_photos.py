import json
import urllib.error
import urllib.parse

import numpy as np
import pytest
from pyproj import Transformer
from scipy.spatial.transform import Rotation

from camera import level_rotation, upright
from photos import FULL, around, disagrees, fetch, guesswork, lean_of, list_squares, projection, trusted, turned


def test_a_roof_that_cannot_be_read_is_not_a_mismatch():
    assert disagrees(1.2)
    assert not disagrees(np.inf) and not disagrees(0.1)


def test_a_small_wall_seen_from_far_away_is_guesswork():
    small = {"start": (0, 0), "end": (5, 0), "length": 5}
    large = {"start": (0, 0), "end": (25, 0), "length": 25}
    far, near = {"east": 2, "north": 40}, {"east": 2, "north": 12}
    assert guesswork(small, far)
    assert not guesswork(small, near)
    assert not guesswork(large, far)


def taken(quality, moved=1e-4):
    return {"geometry": {"coordinates": [-81.1, 32]}, "computed_geometry": {"coordinates": [-81.1 + moved, 32]}, "quality_score": quality}


def test_night_and_blur_are_not_trusted_and_an_unsolved_position_only_half():
    assert trusted(taken(0.7), False) == trusted(taken(None), False) == 1
    assert 0.1 < trusted(taken(0.35), False) < 0.2 < trusted(taken(0.5), False) < 0.7
    assert trusted(taken(0.25), False) == 0
    assert trusted(taken(0.7, 0), False) == 0.5
    assert trusted(taken(0.7, 0), True) == 1


def test_a_photo_is_moved_from_satellite_to_survey_ground():
    east, north = projection(26910, (730111.1, 4206834.94))(-120.38, 37.98)
    assert abs(east - 1.46) < 0.05 and abs(north + 0.24) < 0.05


def test_true_north_leans_away_from_the_middle_of_the_zone():
    assert abs(lean_of(26910, -120.38, 37.98) + 1.61) < 0.01
    assert abs(lean_of(26910, -123, 37.98)) < 0.01 < lean_of(26910, -125, 37.98)


def test_a_photo_is_turned_to_the_north_of_the_map():
    facing = Rotation.from_matrix(level_rotation(30)).as_rotvec()
    assert np.allclose(upright(turned(facing, -1.6)), level_rotation(28.4))


def test_only_photos_around_a_spot_are_kept():
    to_world = Transformer.from_crs(26913, 4326, always_xy=True)
    spots = {"near": (500100, 4400000), "moved": (500900, 4400000), "far": (500000, 4401000)}
    items = [{"id": name, "geometry": {"coordinates": to_world.transform(*spot)}} for name, spot in spots.items()]
    items[1]["computed_geometry"] = {"coordinates": to_world.transform(500010, 4399990)}
    assert [item["id"] for item in around(items, to_world, (500000, 4400000), 300)] == ["near", "moved"]


def test_a_square_with_too_many_photos_is_asked_again_in_quarters(monkeypatch):
    asked = []

    def fetch(url, token, patient):
        west, south, east, north = map(float, urllib.parse.parse_qs(url.split("?")[1])["bbox"][0].split(","))
        asked.append(east - west)
        return json.dumps({"data": [{"id": f"{west}{south}"}] * (FULL if east - west > 1 else 3)})

    monkeypatch.setattr("photos.fetch", fetch)
    assert len(list_squares("https://x/", {"fields": "id"}, [(0, 0, 2, 2)], "")) == FULL + 12
    assert asked == [2, 1, 1, 1, 1]


def test_a_square_the_service_fails_on_is_asked_again_in_quarters(monkeypatch):
    def fetch(url, token, patient):
        west, _, east, _ = map(float, urllib.parse.parse_qs(url.split("?")[1])["bbox"][0].split(","))
        if east - west > 1 or west:
            raise urllib.error.HTTPError(url, 500, "busy", {}, None)
        return json.dumps({"data": [{"id": "a"}]})

    monkeypatch.setattr("photos.fetch", fetch)
    assert len(list_squares("https://x/", {}, [(0, 0, 2, 2)], "")) == 2


def answering(monkeypatch, answer):
    asked = []

    def fetch(url, token, patient):
        west, _, east, _ = map(float, urllib.parse.parse_qs(url.split("?")[1])["bbox"][0].split(","))
        asked.append((east - west, patient))
        return json.dumps({"data": answer(url, east - west)})

    monkeypatch.setattr("photos.fetch", fetch)
    return asked


def test_out_of_time_every_square_is_still_asked_once_but_a_full_one_is_not_split(monkeypatch):
    asked = answering(monkeypatch, lambda url, size: [{"id": "a"}] * FULL)
    found = list_squares("https://x/", {}, [(0, 0, 2, 2), (2, 0, 4, 2), (4, 0, 6, 2)], "", 0)
    assert len(found) == 3 * FULL and [size for size, _ in asked] == [2, 2, 2]


def test_out_of_time_a_square_that_failed_is_still_split(monkeypatch):
    def answer(url, size):
        if size > 1:
            raise urllib.error.HTTPError(url, 500, "too many", {}, None)
        return [{"id": "a"}]

    asked = answering(monkeypatch, answer)
    assert len(list_squares("https://x/", {}, [(0, 0, 2, 2)], "", 0)) == 4
    assert [patient for _, patient in asked] == [False] * 5


def test_a_square_too_big_for_the_service_is_not_asked_again_as_it_is(monkeypatch):
    calls = []

    def refuse(request, timeout):
        calls.append(request.full_url)
        raise urllib.error.HTTPError(request.full_url, 500, "too many", {}, None)

    monkeypatch.setattr("photos.urllib.request.urlopen", refuse)
    monkeypatch.setattr("photos.time.sleep", lambda seconds: None)
    for patient, times in ((False, 1), (True, 4)):
        calls.clear()
        with pytest.raises(urllib.error.HTTPError):
            fetch("https://x/", patient=patient)
        assert len(calls) == times
