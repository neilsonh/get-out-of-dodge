import numpy as np

from settled import settled

LAWN, DIRT, ROAD, NIGHT = (70, 100, 60, 170), (190, 160, 120, 190), (110, 110, 112, 100), (15, 15, 20, 14)


def photo(square, shadow=False):
    pixels = np.empty((4, 800, 800), "uint8")
    pixels[:] = np.array(ROAD)[:, None, None]
    pixels[:, :160] = np.array(LAWN)[:, None, None]
    pixels[3] += (np.arange(800) // 4 % 5).astype("uint8")
    pixels[:, 300:500, 300:500] = np.array(square)[:, None, None]
    pixels[3, 300:500, 300:500] += (np.arange(200) // 4 % 5).astype("uint8")
    if shadow:
        pixels[:, 500:506, 300:500] = np.array(NIGHT)[:, None, None]
    return pixels


def small(pixels):
    return pixels.reshape(4, 200, 4, 200, 4).mean((2, 4)).astype("uint8")


def year(pixels):
    return (lambda: small(pixels)), (lambda rows, columns: pixels[:, rows, columns])


def test_a_dug_up_lawn_comes_back_from_an_earlier_year():
    result, area = settled(photo(DIRT), [year(photo(DIRT)), year(photo(LAWN))], small)
    assert 8000 < area < 13000
    assert result[3, 400, 400] > result[0, 400, 400] + 40


def test_ground_that_was_always_bare_is_left_alone():
    newest = photo(DIRT)
    result, area = settled(newest, [year(photo(DIRT)), year(photo(DIRT))], small)
    assert area == 0 and (result == newest).all()


def test_an_old_shadow_is_not_copied_onto_the_road():
    result, _ = settled(photo(DIRT), [year(photo(LAWN, shadow=True))], small)
    assert result[:3, 503, 400].tolist() == list(ROAD[:3])


def test_no_older_photos_are_read_when_nothing_is_dug_up():
    def unread():
        raise AssertionError

    assert settled(photo(LAWN), [(unread, unread)], small)[1] == 0
