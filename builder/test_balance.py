import numpy as np

from balance import balanced, correction, road_color


def street(road):
    pixels = np.full((60, 80, 3), 200, "uint8")
    pixels[30:] = road
    kinds = np.full((60, 80), 2, "uint8")
    kinds[30:] = 0
    return pixels, kinds


def fixed(road):
    pixels, kinds = street(road)
    return balanced(pixels, correction(road_color([(pixels, kinds)])))


def test_a_purple_road_turns_gray():
    road = fixed((94, 102, 142))[50, 40].astype(int)
    assert np.ptp(road) < 8 and 90 < road.mean() < 120


def test_a_gray_or_warm_road_leaves_the_photo_alone():
    for road in ((120, 122, 124), (150, 135, 115)):
        assert (fixed(road) == street(road)[0]).all()


def test_white_stays_white():
    pixels, kinds = street((94, 102, 142))
    pixels[:10] = 253
    assert (balanced(pixels, correction(road_color([(pixels, kinds)])))[5, 5] == 253).all()


def test_a_photo_without_road_is_left_alone():
    assert correction(road_color([])) is None
