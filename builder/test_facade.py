import numpy as np

from facade import finish, sky_mask, squared, steps


def street():
    image = np.zeros((200, 300, 3), "f4")
    image[:60] = (110, 160, 220)
    image[60:] = (150, 80, 60)
    image[120:150, 100:140] = (120, 165, 225)
    return image


def test_sky_goes_but_blue_window_stays():
    sky = sky_mask(street(), 100)
    assert sky[5:50].mean() > 0.95
    assert not sky[62:].any()


def test_wall_color_ignores_the_sky():
    front, color = finish(street(), 1, 40)
    red, blue = int(color[1:3], 16), int(color[5:7], 16)
    assert red > blue * 1.8
    assert front.mode == "RGBA"


def test_a_ragged_top_becomes_level_steps():
    depths = np.concatenate([10 + np.arange(200) % 7, 90 + np.arange(200) % 9])
    flat = steps(depths, 100, 40)
    assert len(np.unique(flat)) == 2
    assert flat[0] < 20 and flat[-1] > 85


def test_a_wall_that_reaches_its_top_is_left_alone():
    clear = np.zeros((200, 300), bool)
    clear[:60] = True
    pixels = np.zeros((200, 300, 3), "uint8")
    assert squared(pixels, clear, 1.5, 40)[1] is clear


def test_a_short_photo_is_cut_level_and_columns_without_photo_stay_open():
    clear = np.zeros((400, 300), bool)
    clear[:200] = True
    clear[:215, ::9] = True
    clear[:, :20] = True
    _, cut = squared(np.zeros((400, 300, 3), "uint8"), clear, 1.5, 40)
    assert cut[:, :20].all()
    assert len(np.unique(cut[:, 20:].sum(axis=0))) == 1
