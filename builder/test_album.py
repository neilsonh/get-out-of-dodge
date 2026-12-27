import numpy as np
import shapely

from album import Album, best, detail, framed, shared

WALL = {"start": (0, 10), "end": (12, 10), "length": 12, "out": (0, -1), "bottom": 0, "top": 6}


def photo(key, east=6, north=1, **changes):
    made = {"id": key, "east": east, "north": north, "up": 2.2, "around": True, "kind": "spherical", "lens": None, "compass": 0, "rotation": None, "size": (4000, 2000), "age": 1, "quality": 0.8, "trip": key, "url": "x"}
    return {**made, **changes}


def plain(key, **changes):
    return photo(key, around=False, kind="perspective", lens=[0.85, 0, 0], size=(4000, 3000), **changes)


def album(*photos, blocks=()):
    return Album(photos, shapely.STRtree([shapely.box(0, 10, 12, 20), *blocks]))


def names(ranked):
    return [one[2]["id"] for one in ranked]


def test_a_photo_from_straight_ahead_ranks_first_and_one_from_behind_not_at_all():
    assert names(album(photo("slanted", east=16), photo("ahead"), photo("behind", north=19)).ranked(WALL)) == ["ahead", "slanted"]


def test_an_ordinary_photo_must_face_the_wall():
    assert names(album(plain("facing", north=-6), plain("away", north=-6, compass=180)).ranked(WALL)) == ["facing"]


def test_a_photo_with_a_building_in_the_way_is_left_out():
    assert album(photo("hidden", north=-10), blocks=[shapely.box(2, -4, 10, -2)]).ranked(WALL) == []


def test_a_wall_outside_the_frame_does_not_count():
    assert framed(WALL, plain("far", north=-20)) == 1
    assert framed(WALL, plain("turned", north=-20, compass=50)) < 0.1
    assert 0.2 < framed(WALL, plain("close", north=4)) < 0.8


def test_a_nearer_photo_shows_more_detail_and_a_slanted_one_less():
    near, far, slanted = photo("a"), photo("b", north=-20), photo("c", east=26, north=1)
    assert detail(WALL, near)[0] > detail(WALL, far)[0] > detail(WALL, slanted)[0]
    assert detail(WALL, near)[1] > 0.99 > detail(WALL, slanted)[1]


def test_a_photo_that_cannot_be_downloaded_is_ignored():
    assert album(photo("gone", url=None), photo("there")).ranked(WALL)[0][2]["id"] == "there"


def ranked(*pairs):
    return [(score, 1.0, photo(key, trip=trip)) for key, score, trip in pairs]


def test_no_more_than_two_photos_of_a_wall_come_from_one_drive():
    picked = best(ranked(("a", 9, "x"), ("b", 8, "x"), ("c", 7, "x"), ("d", 1, "y")), 3)
    assert [one["id"] for _, one in picked] == ["a", "b", "d"]


def test_far_walls_share_the_photos_that_show_many_of_them():
    first = ranked(("own", 10, "x"), ("both", 8, "y"))
    second = ranked(("other", 10, "z"), ("both", 9, "y"))
    assert [names(found) for found in shared([first, second], [1, 1])] == [["both"], ["both"]]


def test_a_much_worse_photo_is_not_shared():
    first = ranked(("own", 10, "x"), ("both", 2, "y"))
    second = ranked(("both", 9, "y"))
    assert [names(found) for found in shared([first, second], [1, 1])] == [["own"], ["both"]]


def test_photos_that_see_a_whole_wall_are_listed_for_it():
    side = {**WALL, "start": (0, 20), "end": (0, 10), "out": (-1, 0), "length": 10}
    pictures = album(photo("front"), photo("corner", east=-8, north=2))
    assert {key: len(walls) for key, walls in pictures.seeing([WALL, side], {"front", "corner"}).items()} == {"front": 1, "corner": 2}
