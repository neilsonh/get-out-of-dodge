import json

import numpy as np
from PIL import Image

from finder import BUILDING, SKY
from landmarks import FOUND, SURE, color_of, fold, freestanding, furthest, matched, settled, standing, taken, words


def scene(sky=(120, 160, 220), roof=(150, 150, 155), wall=(166, 100, 80)):
    pixels, kinds = np.zeros((200, 300, 3), "uint8"), np.zeros((200, 300), "uint8")
    pixels[:], kinds[:] = sky, SKY
    pixels[60:110, 60:240], pixels[110:180, 60:240] = roof, wall
    kinds[60:180, 60:240] = BUILDING
    pixels[180:], kinds[180:] = (90, 120, 60), 0
    return pixels, kinds


def test_only_photos_named_after_a_building_and_taken_near_it_count():
    buildings = [{"name": "City Center Temple", "points": [[0, 0], [10, 10]]}, {"name": "Temple", "points": [[0, 0]]}, {"name": None, "points": [[0, 0]]}]
    photos = [("a", words("City Center Temple 03.jpg"), (50, 0)), ("b", words("City Center Temple.jpg"), (900, 0)), ("c", words("Temple garden.jpg"), (0, 0))]
    assert matched(buildings, photos) == {0: ["a"]}


def test_the_color_comes_from_the_wall_and_not_the_roof():
    pixels, kinds = scene()
    color = color_of(Image.fromarray(pixels), lambda small: np.asarray(Image.fromarray(kinds).resize(small.shape[1::-1], Image.NEAREST)))
    red, _, blue = (int(color[at : at + 2], 16) for at in (1, 3, 5))
    assert red > blue + 40


def test_closeups_and_night_shots_are_skipped():
    pixels, kinds = scene()
    assert standing(pixels.astype("f4"), kinds) is not None
    assert standing(pixels.astype("f4"), np.full_like(kinds, BUILDING)) is None
    assert standing(scene(sky=(10, 10, 30))[0].astype("f4"), kinds) is None


def test_photos_have_to_agree():
    assert settled(["#a67e63"]) is None
    assert settled(["#a67e63", "#203040", "#e0e0e0", "#50a050"]) is None
    assert settled(["#a67e63", "#a27d62", "#b0876c", "#909183"]) == {"color": "#a67e63", "size": SURE}


def test_the_year_is_read_from_any_wording():
    assert taken({"DateTimeOriginal": {"value": "Taken on 20 May 2017, 13:34"}}) == 2017
    assert taken({"DateTimeOriginal": {"value": "circa 1923"}}) == 1923 and taken({}) is None


def read_as(kinds):
    return lambda small: np.asarray(Image.fromarray(kinds).resize(small.shape[1::-1], Image.NEAREST))


def test_a_shop_front_is_not_taken_for_the_wall():
    pixels, kinds = scene(roof=(166, 100, 80))
    pixels[132:180, 60:240] = (60, 65, 75)
    assert color_of(Image.fromarray(pixels), read_as(kinds)) is None


def test_buildings_in_a_row_are_left_out():
    def box(left):
        return {"points": [[left, 0], [left + 10, 0], [left + 10, 10], [left, 10]]}

    assert freestanding([box(0), box(10), box(40)]) == {2}


def test_the_buildings_furthest_from_the_start_come_first():
    buildings = [{"points": [[east, 0], [east + 10, 10]]} for east in (0, 300, 100)]
    assert furthest({0, 1, 2}, buildings, (0, 0)) == [1, 2, 0]


def test_a_color_from_a_street_photo_is_kept(tmp_path):
    town, raw = tmp_path / "town", tmp_path / "raw"
    (town / "walls").mkdir(parents=True)
    raw.mkdir()
    street, other, landmark = ({"color": color, "size": 5} for color in ("#111111", "#222222", "#333333"))
    (town / "walls" / "walls.json").write_text(json.dumps([{"building": 1, "tone": street}, {"building": 2, "tone": None}]))
    (town / "walls" / "tones.json").write_text(json.dumps({"1": street, "2": other}))
    fold(town, raw)
    assert json.loads((town / "walls" / "tones.json").read_text()) == {"1": street, "2": other}
    (raw / FOUND).write_text(json.dumps({"1": landmark, "2": landmark, "3": landmark}))
    fold(town, raw)
    assert json.loads((town / "walls" / "tones.json").read_text()) == {"1": street, "2": landmark, "3": landmark}
