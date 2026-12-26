import numpy as np

from facade import finish, sky_mask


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
